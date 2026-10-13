LocAI v6.8.3.4 candidate: browser workflows and existing Windows launcher remain unchanged. Provider-live and owner visual acceptance are separate; see V6_8_3_4_OWNER_SMOKE.md. No local machine/data changes were made by this cloud build.

LocAI Studio — running on Windows
=================================

v6.3 note: the new generative workflows remain browser features. Folder-based
"Save All" requires a browser that implements the directory picker; use the
ZIP fallback everywhere else. Provider capability/runtime verification still
depends on the user's own keys and does not change the Windows launcher.

Short version: the app works on Windows. The one-command Mac launcher does not,
so there is a separate one for you.

    npm run dev:win

That is the whole difference.


WHAT WORKS ON WINDOWS
---------------------
Everything in the app itself. xAI, GPT, Gemini and Kimi; Compare and Roundtable;
Projects; the Gallery and the whole archive. LocAI is a browser application —
the operating system underneath does not change how it behaves, and there is no
Mac-specific code anywhere in the app.

The only Mac-specific thing in the project is the DEV LAUNCHER, the small script
that starts things up for you. The Mac one also starts a local image backend,
and it does that with Unix-only commands (shell scripts, process groups). On
Windows it fails immediately with an ENOENT error before the UI ever appears.

`npm run dev:win` starts the UI and nothing else, which is all Windows needs
today.


FIRST-TIME SETUP
----------------
1. Install Node.js (LTS) from https://nodejs.org — take the default options.
   To confirm it worked, open a new PowerShell window and run:

       node --version

   Anything starting with v20, v22 or later is fine.

2. Unzip this folder somewhere you can find again, for example your Documents
   folder. Avoid OneDrive-synced folders; sync can lock files while npm writes
   them.

3. Open PowerShell IN THAT FOLDER. The easy way: open the folder in File
   Explorer, click the address bar, type `powershell`, press Enter.

4. Install the dependencies. This downloads a few hundred megabytes and takes a
   couple of minutes:

       npm ci --ignore-scripts

5. Start the app:

       npm run dev:win

6. Vite prints a line like `Local: http://localhost:5173/`. Open that in your
   browser. Chrome or Edge are both fine.

Leave the PowerShell window open while you use the app — closing it stops the
server. Press Ctrl-C in that window to quit properly.


EVERY TIME AFTER THAT
---------------------
Open PowerShell in the folder and run `npm run dev:win`. That is it. You only
run `npm ci` again if you install a new version of the app.


API KEYS
--------
Keys are entered in the app, under each provider's Account tab, and stored in
your browser. Nothing is entered at the command line and no keys live in this
folder.


THE PORT MATTERS — READ THIS ONE
--------------------------------
Your entire archive (every generation, thumbnail, prompt and collection) is
stored by the BROWSER, against the exact address you opened. The browser treats
http://localhost:5173 and http://localhost:5174 as two different, unrelated
sites with two separate archives.

So: always open the app at the same address. If Vite ever says port 5173 is
busy and it is using 5174 instead, stop it (Ctrl-C), close whatever else is
using 5173, and start again. Otherwise the app will look empty — your work is
not lost, it is simply filed under the other address.


LOCAL IMAGE GENERATION (Forge / unComfy) — OPTIONAL
---------------------------------------------------
You do not need either of these. Without them the app boots normally and the
Forge and unComfy entries in the sidebar are simply marked "offline". Nothing
is broken or locked.

If you do use them, on Windows you start them yourself:

  * ComfyUI — run its own `run_nvidia_gpu.bat` (or `run_cpu.bat`), wait for it
    to finish loading, then open unComfy → Backend in LocAI and press
    Reconnect.
  * Forge / A1111 — run `webui-user.bat`. It must be started with the API
    enabled: open `webui-user.bat` in Notepad and make sure the line reads

        set COMMANDLINE_ARGS=--api

    then save, run it, and press Reconnect on the Forge → Backend tab.

LocAI talks to these over HTTP on 127.0.0.1 and never reads your disk, so it
does not need to know where they are installed. Only one local backend should
run at a time — two will exhaust your video memory.


IF SOMETHING GOES WRONG
-----------------------
"npm is not recognised"
    Node is not installed, or PowerShell was open before you installed it.
    Close the window, open a new one, try again.

"cannot be loaded because running scripts is disabled"
    Windows script policy. In PowerShell, run:
        Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
    Answer Y, then try again.

"Could not find Vite in node_modules"
    Step 4 did not finish. Run `npm ci --ignore-scripts` again and watch for
    errors.

The app opens but the Gallery is empty
    Almost always the port. See "THE PORT MATTERS" above.

Anything else
    Run `npm run build`. If that prints errors, copy them out — they say more
    than the browser will.


WHAT IS NOT SUPPORTED YET
-------------------------
One-command startup of a local backend, the way `npm run dev` does on macOS.
Doing that properly on Windows means process groups, taskkill, and finding .bat
files, and it needs to be written by someone who can test it on a Windows
machine. Rather than ship an untested guess, `dev:win` starts the UI only and
says so.
