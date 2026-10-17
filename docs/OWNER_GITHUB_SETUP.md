# Setting up GitHub Desktop and LocAI's GitHub access — plain-language guide

This guide gets LocAI ready to read your issues and publish its work to GitHub **safely**. You do Parts 1–4 once. Part 5 (the GitHub key) waits until you approve the first live run. Nothing here lets LocAI merge, tag, or touch your main branch.

**What you're building, in one picture:**
your everyday LocAI folder (the one you run) stays untouched → LocAI works on a **second copy** of the repo → finished work goes to GitHub as a **draft pull request** on a branch named `locai/issue-…` → you review it in GitHub Desktop → you decide.

---

## Before you start

- GitHub Desktop is installed and signed in to your GitHub account. (You have this.)
- LocAI runs normally on your Mac.
- The native approval windows use Apple's command-line developer tools. LocAI's speech helper already needs them, so you almost certainly have them. If macOS ever asks to install "command line developer tools", click **Install**.

---

## Part 1 — Make a second copy of the repo for LocAI to work on

Why: you keep running LocAI from your everyday folder. LocAI builds on a separate copy, so its work can never disturb the app you're using.

1. Open **GitHub Desktop**.
2. Menu bar: **File → Clone Repository…**
3. Click the **GitHub.com** tab and select **tylerboor-gif/LocAI-Studio**.
4. In **Local Path**, choose a location and change the folder name to `LocAI-Studio-work` (so it's obviously the work copy). Example: `/Users/<you>/Developer/LocAI-Studio-work`.
5. Click **Clone**. Wait for it to finish.

You now have two folders: your everyday one, and `LocAI-Studio-work`.

## Part 2 — Check the work copy points at the right GitHub repo

LocAI refuses to publish from a folder whose GitHub address isn't exactly yours. This check takes 20 seconds.

1. In GitHub Desktop, make sure the top-left **Current Repository** says `LocAI-Studio-work`.
2. Menu bar: **Repository → Repository Settings… → Remote**.
3. **Primary remote repository (origin)** should read exactly:
   `https://github.com/tylerboor-gif/LocAI-Studio.git`
4. If it does, click **Cancel**. Done. (If it's different, tell your builder before going further.)

## Part 3 — Put the work copy on the branch you want LocAI to build from

1. Click **Current Branch** (top middle).
2. Pick the branch your current work lives on (for this release, `feat/v6.8.4.3-github-native-debt`, or whatever your builder tells you).
3. Click **Fetch origin**, then **Pull origin** if it appears.

**Important:** don't switch branches in this work copy while a LocAI job is running or between staging and authorizing publishing. LocAI checks that the copy it staged is exactly the commit it publishes on top of, and it stops if they differ.

## Part 4 — Tell LocAI where the work copy is

1. In GitHub Desktop: **Repository → Show in Finder**. A Finder window opens on `LocAI-Studio-work`.
2. In Finder, click once on the `LocAI-Studio-work` folder, hold the **Option** key, right-click it, and choose **Copy "LocAI-Studio-work" as Pathname**.
3. In LocAI, open the **Repository** panel and use **Add a folder**. Paste the path and confirm.

LocAI only ever **reads** this folder to make its contained copy. It never writes to it.

---

## Part 5 — Create LocAI's GitHub key (only when you approve the first live run)

This key lets LocAI read your issues, comment when you approve, push its own `locai/issue-…` branches, and open draft pull requests. It deliberately **cannot** change workflows, settings or secrets.

1. On github.com, click your profile picture (top right) → **Settings**.
2. Left sidebar, at the bottom: **Developer settings → Personal access tokens → Fine-grained tokens**.
3. Click **Generate new token**.
4. **Token name:** `LocAI publisher`. **Expiration:** 90 days.
5. **Resource owner:** your account (`tylerboor-gif`).
6. **Repository access:** choose **Only select repositories** and select **LocAI-Studio**. Nothing else.
7. Under **Permissions → Repository permissions**, set exactly these and leave everything else at **No access**:
   - **Contents:** Read and write
   - **Issues:** Read and write
   - **Pull requests:** Read and write
   - **Metadata:** Read-only (GitHub sets this automatically)

   Double-check that **Workflows**, **Administration**, **Actions** and **Secrets** all say **No access**.
8. Click **Generate token**. GitHub shows it **once**. Keep this page open for Part 6.

**Never paste this key into a chat, an email, a browser box or a file.** The only place it goes is the macOS window in Part 6.

## Part 6 — Connect LocAI to GitHub

1. In LocAI, open the **Work Queue**.
2. Click **Connect GitHub…**.
3. A native macOS window appears. Paste the key there and confirm. It's stored in your Mac's Keychain, not in LocAI or your browser.
4. Click **Refresh issues**. Your GitHub issues should appear.
5. Close the GitHub tab that showed the key.

---

## Part 7 — Running an issue job through the remote lane

The remote lane means all of the job's building and testing happens in a provider's cloud environment (OpenAI Hosted Shell or Claude Managed Agent). LocAI never runs that code on your Mac. It only receives files and checks them.

1. In the Work Queue, hand the issue to the Hub as a code job, the way you do today.
2. Stage the work copy (**Choose and stage a repository** → pick `LocAI-Studio-work`).
3. In the job's **Branch publishing** panel:
   1. Pick the **Environment**.
   2. Check the **focused checks** list (package scripts run at each gate).
   3. Tick the box approving that this job's source code is sent to that provider. This is your explicit consent, and it's recorded.
   4. Click **Enable remote-verified lane**. This is one-way for this job.
4. Fill in the grant: **allowed paths**, **recorded spend limit**, **expiry** (up to 24 hours), and whether **dependency/build file changes** are allowed. Leave that unticked unless the task truly needs it.
5. Click **Authorize branch publishing…**. A macOS window titled **"Approve this exact LocAI publishing step?"** shows the exact grant. Read it, then approve.
6. Run the job. Each gate that passes its checks remotely is pushed automatically as a commit on `locai/issue-<number>-job-<id>`. Nothing else is touched.
7. When the work is done, enter the **target branch** and a **title**, click **Preview draft PR**, read the preview, then **Open draft PR…**. macOS asks you to approve once more.

LocAI stops there. It never merges.

## Part 8 — Review and smoke test in GitHub Desktop

1. In GitHub Desktop, click **Fetch origin**.
2. **Current Branch** → choose `locai/issue-…`.
3. Click the **History** tab. Each LocAI commit is listed; click one to see exactly what changed (red removed, green added).
4. **Look extra carefully** at changes to `package.json`, `package-lock.json`, anything in `scripts/`, or config files. Those run on your Mac when you install or build.
5. To smoke test, switch your **everyday** folder to that branch the same way, run LocAI as usual, then switch back to your stable branch afterward.
6. If it's good, continue your normal flow (qualification, then merge on GitHub when you choose). If not, leave a comment on the draft PR or close it. Nothing reached your main branch either way.

---

## Part 9 — Safety switches

- **Stop a job's publishing:** in the Branch publishing panel, click **Revoke publishing grant**.
- **Cut off LocAI's GitHub access entirely:** on github.com → Settings → Developer settings → Fine-grained tokens → **LocAI publisher** → **Revoke**.
- **Never merge** a LocAI pull request before your smoke test.
- **Optional extra lock:** GitHub's free plan can't protect branches on a private repo. **GitHub Pro** (a few dollars a month) lets you lock `main` so nothing can change it without an approved pull request. Until then, LocAI's own branch rule and the key's limited permissions are your protection.

## If something goes wrong

| You see | What it means | What to do |
| --- | --- | --- |
| "Local execution is refused for a remote-verified job" | Working as designed: this job only runs in the cloud environment. | Nothing. Use the Hub to run its gates. |
| "Source transfer exceeds the contract" | The code being sent is too big for one transfer. | Ask your builder to narrow the job's source; LocAI won't raise the limit. |
| "The contained copy changed…" / a conflict | The work copy moved (branch switch or edits) after staging. | Put the work copy back on the staged branch, or restage. |
| A checkpoint marked FAIL, "not applied" | The returned files didn't match what the cloud environment actually tested. | Nothing was applied. Rerun that gate. |
| "A checkpoint … was interrupted" | LocAI saved it before a crash or restart. | Click **Recover from saved checkpoint**. |
| The macOS approval window never appears | The native helper couldn't start. | Make sure command line developer tools are installed, then try again. |
