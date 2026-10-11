# LocAI v6.2 — Git Start Here (Ty edition)

This is intentionally the short version. Git can stay entirely on your Mac; GitHub is not required.

## What Git changes

Instead of duplicating the whole LocAI folder before every experiment, Git stores snapshots inside a hidden `.git` folder. Nothing is uploaded unless you later configure a remote and explicitly push.

Git is **version history**, not an off-machine backup. Keep occasional milestone ZIPs somewhere else.

## After v6.2 passes locally

Open Terminal, type `cd ` (including the space), drag the v6.2 folder into Terminal, press Return.

Then run one line at a time:

```bash
git --version
```

If that works:

```bash
git init
git branch -M main
```

Set an identity for this repo only:

```bash
git config user.name "Ty"
git config user.email "ty@locai.local"
```

Inspect before snapshotting:

```bash
git add -A
git status --short
```

Make the first known-good snapshot:

```bash
git commit -m "Baseline LocAI v6.2 spend-integrity build"
```

Prove there is nowhere configured to upload:

```bash
git remote -v
```

Expected output: **nothing**.

For the next experimental build:

```bash
git switch -c next-build
```

That is enough Git to start. Do not learn rebasing, remotes, GitHub, cherry-picking, or terminal wizardry before you need them.
