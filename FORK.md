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

All upstream workflows are disabled in the settings of this fork. They need paid runners and secrets that the fork does not have. An upstream update can add new workflows that are enabled, so check after each update:

```sh
gh workflow list --repo STmihan/t3code-stmihan
```

The command lists only enabled workflows. Disable one with:

```sh
gh workflow disable <id> --repo STmihan/t3code-stmihan
```
