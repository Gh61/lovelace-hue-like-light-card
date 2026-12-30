#!/usr/bin/env node
/**
 * ha-sync - keeps the Home Assistant frontend source copied into `src/ha/` in sync with upstream.
 *
 * The manifest `src/ha/ha-sync.json` lists the upstream repository, the synced commit and the copied files
 * (paths relative to the upstream `src/`; the local copy lives at `src/ha/<path>`).
 *
 * Commands:
 *   node scripts/ha-sync.mjs check [<ref>]
 *       Compares the local `src/ha/` with upstream at the manifest commit (or at <ref>) and lists
 *       identical / locally modified / missing files. Exit code 1 when anything differs.
 *   node scripts/ha-sync.mjs update <ref> [--new-baseline]
 *       Writes pristine copies of all manifest files at <ref> into the vendor branch `ha-upstream`
 *       (temporary worktree, one commit) together with the updated manifest. The local vendor branch
 *       is first brought in line with `origin/ha-upstream` (created or fast-forwarded; the command
 *       stops when they have diverged or the remote cannot be reached).
 *       `--new-baseline` restarts the vendor branch from the current HEAD instead - only for
 *       recreating a lost baseline (docs/development.md).
 *       Merge the vendor branch into the development branch afterwards: `git merge ha-upstream`.
 *       Git then does a 3-way merge, so local adaptations in `src/ha/` survive upstream changes.
 *
 * <ref> is a commit sha, tag or branch of the upstream repository (e.g. `dev`, `20260101.0`).
 * The upstream repository is cached in `node_modules/.cache/ha-frontend` (partial clone, sparse checkout).
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LocalDir = join(RepoRoot, 'src', 'ha');
const ManifestPath = join(LocalDir, 'ha-sync.json');
const CacheDir = join(RepoRoot, 'node_modules', '.cache', 'ha-frontend');
const VendorBranch = 'ha-upstream';
const VendorRemote = 'origin';
const UpstreamSrc = 'src';
const NewBaselineOption = '--new-baseline';
/** Exit code of `git ls-remote --exit-code` when the remote has no matching ref. */
const LsRemoteNoMatch = 2;

function git(args, cwd = RepoRoot, options = {}) {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options }).trimEnd();
}

/** Runs a git command that answers through its exit code; returns the code instead of throwing. */
function gitExitCode(args) {
    const result = spawnSync('git', args, { cwd: RepoRoot, stdio: ['ignore', 'ignore', 'inherit'] });
    if (result.error)
        throw result.error;
    return result.status;
}

function isAncestor(ancestor, descendant) {
    const exitCode = gitExitCode(['merge-base', '--is-ancestor', ancestor, descendant]);
    if (exitCode !== 0 && exitCode !== 1)
        throw new Error(`cannot compare ${ancestor} with ${descendant} (git merge-base ended with ${exitCode})`);
    return exitCode === 0;
}

function readManifest() {
    return JSON.parse(readFileSync(ManifestPath, 'utf8'));
}

function writeManifest(path, manifest) {
    writeFileSync(path, JSON.stringify(manifest, null, 4) + '\n');
}

/** Makes sure the upstream cache exists and contains <ref>; returns the resolved full commit sha. */
function fetchUpstream(manifest, ref) {
    if (!existsSync(join(CacheDir, '.git'))) {
        mkdirSync(CacheDir, { recursive: true });
        git(['init', '-q'], CacheDir);
        git(['remote', 'add', 'origin', manifest.repository], CacheDir);
        git(['sparse-checkout', 'init', '--no-cone'], CacheDir);
    }
    console.log(`Fetching ${ref} from ${manifest.repository} ...`);
    git(['fetch', '-q', '--depth=1', '--filter=blob:none', 'origin', ref], CacheDir);
    return git(['rev-parse', 'FETCH_HEAD'], CacheDir);
}

/** Checks out exactly the manifest files at <commit> into the cache working tree (one batched blob fetch). */
function checkoutUpstreamFiles(manifest, commit) {
    const patterns = manifest.files.map(file => `/${UpstreamSrc}/${file}`);
    git(['sparse-checkout', 'set', '--no-cone', '--stdin'], CacheDir, { input: patterns.join('\n') + '\n', stdio: ['pipe', 'pipe', 'inherit'] });
    git(['checkout', '-q', '--detach', commit], CacheDir);
}

function readUpstreamFile(file) {
    const path = join(CacheDir, UpstreamSrc, file);
    return existsSync(path) ? readFileSync(path) : null;
}

function readLocalFile(file) {
    const path = join(LocalDir, file);
    return existsSync(path) ? readFileSync(path) : null;
}

function printList(title, items) {
    if (!items.length)
        return;
    console.log(`\n${title} (${items.length}):`);
    items.forEach(item => console.log(`  ${item}`));
}

function check(manifest, ref) {
    const commit = fetchUpstream(manifest, ref ?? manifest.commit);
    checkoutUpstreamFiles(manifest, commit);

    const identical = [];
    const modified = [];
    const missingLocal = [];
    const missingUpstream = [];
    for (const file of manifest.files) {
        const upstream = readUpstreamFile(file);
        const local = readLocalFile(file);
        if (!upstream)
            missingUpstream.push(file);
        else if (!local)
            missingLocal.push(file);
        else if (upstream.equals(local))
            identical.push(file);
        else
            modified.push(file);
    }

    console.log(`\nCompared src/ha with upstream ${commit.slice(0, 9)}${ref ? '' : ' (manifest commit)'}:`);
    console.log(`  identical: ${identical.length}`);
    printList('Locally modified', modified);
    printList('Missing locally', missingLocal);
    printList('Missing upstream (removed or moved in HA)', missingUpstream);

    const differences = modified.length + missingLocal.length + missingUpstream.length;
    process.exitCode = differences ? 1 : 0;
}

/**
 * Prepares the local vendor branch for the next vendor commit: in line with the remote one (created or
 * fast-forwarded), so the vendor history stays linear across machines.
 * The branch starts from the current HEAD only with `newBaseline`: a vendor commit that descends from the
 * development branch makes a plain `git merge` fast-forward to the pristine files (local adaptations lost),
 * so it is only valid for the `merge -s ours` of the baseline procedure.
 */
function prepareVendorBranch(newBaseline) {
    if (newBaseline) {
        git(['branch', '-f', VendorBranch, 'HEAD']);
        console.log(`Restarted the branch ${VendorBranch} from the current HEAD (new baseline).`);
        return;
    }

    const localExists = !!git(['branch', '--list', VendorBranch]);
    const remoteBranch = `${VendorRemote}/${VendorBranch}`;
    const lsRemoteExitCode = gitExitCode(['ls-remote', '--exit-code', VendorRemote, `refs/heads/${VendorBranch}`]);
    if (lsRemoteExitCode === LsRemoteNoMatch) {
        if (!localExists) {
            throw new Error(`the vendor branch ${VendorBranch} exists neither locally nor on ${VendorRemote} - ` +
                `start a new baseline with ${NewBaselineOption} (docs/development.md, "Baseline between a branch and ha-upstream")`);
        }
        return;
    }
    if (lsRemoteExitCode !== 0)
        throw new Error(`cannot check the vendor branch on the remote ${VendorRemote}`);

    git(['fetch', '-q', VendorRemote, `+refs/heads/${VendorBranch}:refs/remotes/${remoteBranch}`]);
    if (!localExists) {
        git(['branch', '-q', '--track', VendorBranch, remoteBranch]);
        console.log(`Created the local branch ${VendorBranch} from ${remoteBranch}.`);
        return;
    }
    // up to date, or ahead with a sync that is not pushed yet
    if (isAncestor(remoteBranch, VendorBranch))
        return;
    if (!isAncestor(VendorBranch, remoteBranch)) {
        throw new Error(`the local branch ${VendorBranch} and ${remoteBranch} have diverged - reset the local one ` +
            `(git branch -f ${VendorBranch} ${remoteBranch}), or pass ${NewBaselineOption} when recreating the baseline`);
    }
    git(['branch', '-f', VendorBranch, remoteBranch]);
    console.log(`Fast-forwarded the local branch ${VendorBranch} to ${remoteBranch}.`);
}

function update(manifest, ref, newBaseline) {
    if (!ref)
        throw new Error('update needs an upstream <ref> (commit, tag or branch)');
    if (git(['status', '--porcelain', '--', 'src/ha']))
        throw new Error('src/ha has uncommitted changes - commit or stash them first');

    const commit = fetchUpstream(manifest, ref);
    checkoutUpstreamFiles(manifest, commit);

    const missingUpstream = manifest.files.filter(file => !readUpstreamFile(file));
    if (missingUpstream.length) {
        printList('Missing upstream (removed or moved in HA) - fix the manifest first', missingUpstream);
        throw new Error('some manifest files do not exist upstream');
    }

    // after everything that can stop the update, so a failed run leaves the vendor branch untouched
    prepareVendorBranch(newBaseline);
    const worktree = mkdtempSync(join(tmpdir(), 'ha-upstream-'));
    try {
        git(['worktree', 'add', '-q', worktree, VendorBranch]);

        const added = [];
        const changed = [];
        for (const file of manifest.files) {
            const target = join(worktree, 'src', 'ha', file);
            const content = readUpstreamFile(file);
            if (!existsSync(target))
                added.push(file);
            else if (!readFileSync(target).equals(content))
                changed.push(file);
            mkdirSync(dirname(target), { recursive: true });
            writeFileSync(target, content);
        }
        const removed = git(['ls-files', 'src/ha'], worktree).split('\n')
            .map(path => path.slice('src/ha/'.length))
            .filter(file => file && file !== 'ha-sync.json' && !manifest.files.includes(file));
        removed.forEach(file => rmSync(join(worktree, 'src', 'ha', file)));

        writeManifest(join(worktree, 'src', 'ha', 'ha-sync.json'), { ...manifest, commit });

        git(['add', '-A', 'src/ha'], worktree);
        if (!git(['status', '--porcelain'], worktree)) {
            console.log(`\n${VendorBranch} is already in sync with ${commit.slice(0, 9)} - nothing to commit.`);
            if (newBaseline)
                console.log('src/ha has no local adaptations, so there is no baseline to record.');
            return;
        }
        git(['commit', '-q', '-m', `build(ha): sync HA frontend source to ${commit.slice(0, 9)}`], worktree);

        console.log(`\nCommitted upstream ${commit.slice(0, 9)} to branch ${VendorBranch}.`);
        printList('Added', added);
        printList('Changed', changed);
        printList('Removed (no longer in manifest)', removed);
        console.log(newBaseline
            ? '\nNext step: record the baseline merge (docs/development.md, "Baseline between a branch and ha-upstream")'
            : `\nNext step: git merge ${VendorBranch}`);
    }
    finally {
        git(['worktree', 'remove', '--force', worktree]);
    }
}

const Usage = `Usage: ha-sync check [<ref>] | ha-sync update <ref> [${NewBaselineOption}]`;
const UsageErrorCode = 2;

function printUsageError(message) {
    console.error(`ha-sync: ${message}\n${Usage}`);
    process.exitCode = UsageErrorCode;
}

function run(command, args) {
    const options = args.filter(arg => arg.startsWith('--'));
    const [ref] = args.filter(arg => !arg.startsWith('--'));
    const unknownOptions = options.filter(option => command !== 'update' || option !== NewBaselineOption);
    if (unknownOptions.length)
        return printUsageError(`unknown option ${unknownOptions.join(' ')}`);

    const manifest = readManifest();
    switch (command) {
        case 'check':
            return check(manifest, ref);
        case 'update':
            return update(manifest, ref, options.includes(NewBaselineOption));
        default:
            return printUsageError(command ? `unknown command ${command}` : 'missing command');
    }
}

const [command, ...args] = process.argv.slice(2);
try {
    run(command, args);
}
catch (error) {
    console.error(`ha-sync: ${error.message}`);
    process.exitCode = 1;
}
