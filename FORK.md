# About this fork

This is a personal, unofficial fork of [pingdotgg/t3code](https://github.com/pingdotgg/t3code). It is not affiliated with T3 Tools, Inc.

## Branches

- `main` is an exact copy of upstream `main`. Never commit to it.
- `stmihan` is the default branch: upstream plus the changes of this fork. It is protected, so every change goes through a pull request.
- Feature branches start from `stmihan` and are merged back into it.

To list what this fork changes:

```sh
git fetch upstream
git diff --stat upstream/main...origin/stmihan
```

## First checkout

```sh
git clone -c core.longpaths=true https://github.com/STmihan/t3code-stmihan.git
cd t3code-stmihan
git remote add upstream https://github.com/pingdotgg/t3code.git
git remote set-url --push upstream DISABLED
```

The last command prevents an accidental push to upstream.

## Pull upstream changes

1. Update `main` in the fork:

   ```sh
   gh repo sync STmihan/t3code-stmihan --branch main
   ```

2. Open a pull request into `stmihan`:

   ```sh
   gh pr create --repo STmihan/t3code-stmihan --base stmihan --head main --title "chore: merge upstream" --body ""
   ```

   Always pass `--repo`. Without it, `gh` can open the pull request in the upstream repository.

3. If GitHub reports no conflicts, merge it with **Create a merge commit**:

   ```sh
   gh pr merge main --repo STmihan/t3code-stmihan --merge
   ```

   Never squash or rebase an upstream pull request, and never delete `main` after the merge. Without the merge commit, Git does not know that these commits are already merged, and later updates conflict again.

4. Update the local checkout:

   ```sh
   git switch stmihan
   git pull --ff-only origin stmihan
   ```

   Then install dependencies again if `pnpm-lock.yaml` changed.

## Resolve conflicts

Do not use **Resolve conflicts** or **Update branch** on GitHub for a pull request from `main`. Both merge `stmihan` into `main`, and `main` stops being a copy of upstream.

Close that pull request and resolve the conflicts in a separate branch:

```sh
git fetch upstream
git fetch origin
git switch --no-track -c sync/upstream origin/stmihan
git merge upstream/main
```

Fix the conflicts and run the checks, then:

```sh
git add -A
git commit
git push -u origin sync/upstream
gh pr create --repo STmihan/t3code-stmihan --base stmihan --head sync/upstream --title "chore: merge upstream" --body ""
```

Merge this pull request with **Create a merge commit** too, then delete the `sync/upstream` branch.

## GitHub Actions

All upstream workflows are disabled in the settings of this fork. They need paid runners and secrets that the fork does not have. Only `Fork Windows Release` (`.github/workflows/fork-release-win.yml`) stays enabled. An upstream update can add new workflows that are enabled, so check after each update:

```sh
gh workflow list --repo STmihan/t3code-stmihan
```

The command lists only enabled workflows. Disable any unexpected workflow with:

```sh
gh workflow disable <id> --repo STmihan/t3code-stmihan
```

## Database

Never add a database migration in this fork. Its number would collide with a later upstream migration, and the database would then skip that one.

## Release an update

The app takes updates from the GitHub releases of this fork, not from upstream. The repository is fixed at build time by `T3CODE_DESKTOP_UPDATE_REPOSITORY`. A build without it has no update button.

Versions look like `0.1.19-stmihan.1`: the version in `apps/desktop/package.json` with the last number raised by one, then a counter. Raise the counter for every release, and start again from 1 after upstream raises its version. The app only offers a higher version than the installed one. Do not use `-nightly` versions, because the app then looks for a separate nightly channel.

### Release via GitHub Actions (default)

Push a `v*-stmihan.*` tag from a clean, pushed `stmihan`:

```sh
VERSION=0.1.19-stmihan.3
git tag "v$VERSION"
git push origin "v$VERSION"
```

The `Fork Windows Release` workflow builds the Windows x64 installer on a free `windows-latest` runner, uploads the three release files as workflow artifacts, and publishes a normal (`--latest`) GitHub Release for that tag. If a runner fails transiently, re-run the failed job in GitHub Actions.

To build and download an installer without publishing a GitHub Release, trigger `Fork Windows Release` manually (`workflow_dispatch`) in GitHub Actions. Manual runs only upload the installer files as workflow artifacts (retained for 7 days).

### Manual local release (fallback)

1. Build a clean, pushed `stmihan` in Git Bash:

   ```sh
   VERSION=0.1.19-stmihan.1
   T3CODE_DESKTOP_UPDATE_REPOSITORY=STmihan/t3code-stmihan vp run dist:desktop:win:x64 --build-version "$VERSION"
   ```

2. Publish all three files. The updater needs `latest.yml`, and the `.blockmap` file makes downloads smaller:

   ```sh
   gh release create "v$VERSION" --repo STmihan/t3code-stmihan --target "$(git rev-parse HEAD)" --latest \
     --title "$VERSION" --notes "What changed" \
     "release/T3-Code-$VERSION-x64.exe" "release/T3-Code-$VERSION-x64.exe.blockmap" release/latest.yml
   ```

   Do not mark it as a pre-release: the updater reads only the latest normal release.

The build is not signed, so Windows can warn when you start the installer by hand.

Desktop SSH environments do not work with these versions unless the same version of `t3` is already on the remote host. The app looks for a server build with its own version in the upstream releases.

## Go back after an update

Before an update is installed, the app copies its database to `~/.t3/update-backups` and keeps the two newest copies. If the copy fails, the update is not installed. The name has the time and the version that made the copy. The database of a WSL backend is not copied.

An older version does not open a database that a newer version has migrated. To go back, restore the copy too. Everything written after the update is lost.

1. Close T3 Code, including the tray icon.
2. In `~/.t3/userdata`, delete `statev2.sqlite-wal` and `statev2.sqlite-shm`, and replace `statev2.sqlite` with the copy.
3. Install the older version from its release.
