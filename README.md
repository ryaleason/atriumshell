<p align="center">
  <img src="docs/images/logo.png" width="112" alt="Atriumshell logo">
</p>

<h1 align="center">Atriumshell</h1>

<p align="center">
  <b>One window for all your terminals: AI agents, dev servers and shells, each with its own name and color.</b>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/platform-Linux%20%7C%20Windows%20%7C%20macOS-informational" alt="Linux, Windows, macOS">
  <img src="https://img.shields.io/badge/status-early-orange" alt="Early version">
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshot-dark.png">
    <img src="docs/images/screenshot-light.png" alt="Atriumshell with four terminals in a grid: a dev server, a git log, a terminal on a second AI account and an incognito terminal">
  </picture>
</p>

You have two Claude Code sessions open, one for your project and one for system chores, plus an `npm run dev` and a shell. They all look the same, so sooner or later you type a project prompt into the wrong agent.

Atriumshell puts every terminal in one window and gives each one a **name, color and icon**. The active terminal's name is in the title bar and highlighted in the sidebar, its color is on its card and in its cursor, and when you switch, its name shows big in the middle for a moment.

> **Status:** early version. Developed and tested on Linux. Windows and macOS builds are made automatically but have not been tested on real machines yet, and bringing programs back after a restart works on Linux only. Reports are very welcome.

## Features

- **Named, colored terminals.** Name every terminal (`Claude · Project`, `Claude · Ops`, `Dev server`) and pick a color and icon. Double-click a name in the sidebar to rename it.
- **Startup folder and command.** Each terminal opens in its own folder and can run a command on start, such as `claude` or `npm run dev`. It runs inside your normal shell, so the shell stays open when the command ends.
- **Comes back after a restart.** Your terminals, their order, groups, layout and settings come back the next time you open Atriumshell. Each terminal's recent output (last 2,000 lines) is saved every 2 seconds and shown again above the new prompt, so even a crash or power cut loses only the last moment. (Claude terminals skip this: Claude shows its own conversation again when it resumes.)
- **See where you are about to type.** When you switch terminal, its name and color show big for a moment.
- **Go to a terminal by name.** Press `Ctrl+Shift+K` (or click the name at the top) and type part of its name, folder or group.
- **Several AI accounts.** Give a terminal its own account in the edit dialog (AI account, then New account) and sign in once inside it: `claude`, `codex` and `opencode` there use that account, while other terminals keep your main one. Not every tool can be separated: `agy` (Antigravity) keeps one sign-in for the whole computer.
- **Incognito terminals.** The incognito button on the left (`Ctrl+Shift+N`) opens a throwaway terminal with fresh sign-ins for the same tools. Its output is not saved, shell history is off (zsh and bash), and its sign-ins are deleted when it closes. It does not come back after a restart.
- **Programs come back.** In a terminal without a startup command, whatever was running when you closed Atriumshell starts again: AI agents (`claude`, `agy`, `opencode`) continue their latest conversation with `--continue`, editors, monitors and dev servers simply run again, and anything else is typed at the prompt for you to confirm with Enter. (Linux for now.)
- **Claude conversations resume.** A terminal that runs `claude` owns one conversation: Atriumshell starts it with `--session-id` and reopens it with `--resume` after a restart, so two Claude terminals in the same folder never swap conversations. Commands that already pass `--resume`, `--continue` or `--session-id` are left as they are.
- **Folder and branch at a glance.** The sidebar shows each terminal's folder and git branch, and for a running command such as a dev server, its last line of output. A terminal whose process ended is marked *exited*; press Enter in it to start it again.
- **Keyboard shortcuts** to switch, create and edit terminals, change the layout and the text size (see below).
- **Layouts.** Show one terminal at a time, or several at once as a grid (up to 3 per row, scrolling down when there are more), side by side or stacked. Each visible terminal gets its own card with its number (the `Ctrl+N` that switches to it), name and color; the ones you are not typing in are dimmed. Double-click a card's title to focus it alone. The terminal list can be hidden to give the grid more room.
- **Resizable cards.** Drag the gaps between cards to make one terminal bigger. Double-click a gap to make them equal again.
- **Groups.** Sort terminals into groups (one per project, say) and switch between them from the menu at the top left. Terminals in other groups keep running in the background.
- **Open the dev server in one click.** When a terminal prints a local address such as `http://localhost:5173`, a button to open it in your browser appears next to it.
- **Light and dark mode**, or follow the system theme. Switch with the sun/moon button on the left rail.
- **Drag to reorder** terminals in the sidebar. Click the empty space below the list to add a terminal.
- Links in the terminal open in your browser.

## Install

Download the file for your system from the [latest release](https://github.com/ryaleason/atriumshell/releases/latest).

| System | File | How |
| --- | --- | --- |
| Linux (any) | `Atriumshell-<version>.AppImage` | `chmod +x Atriumshell-*.AppImage`, then run it |
| Ubuntu, Debian, Mint | `atriumshell_<version>_amd64.deb` | `sudo apt install ./atriumshell_*_amd64.deb` |
| Windows 10 / 11 | `Atriumshell-Setup-<version>.exe` | Run the installer |
| macOS, Apple Silicon (M1 and later) | `Atriumshell-<version>-arm64.dmg` | Open it and drag Atriumshell to Applications |
| macOS, Intel | `Atriumshell-<version>-x64.dmg` | Open it and drag Atriumshell to Applications |

The Windows and macOS builds are not signed with a paid certificate yet, so the system warns the first time:

- **Windows:** SmartScreen says "Windows protected your PC". Click **More info**, then **Run anyway**.
- **macOS:** if it says the app "is damaged" or "cannot be opened", run `xattr -cr /Applications/Atriumshell.app` in Terminal once, then open it again (or right-click the app and choose **Open**).

### Updates

Atriumshell checks for a new release when it starts and every few hours. The Windows installer and the AppImage download it in the background and show **Restart to update** in the title bar; your terminals come back after the restart. The `.deb` and macOS builds can't replace themselves, so they show an **Update** button that opens the download page.

## Keyboard shortcuts

| Action | Linux / Windows | macOS |
| --- | --- | --- |
| New terminal | `Ctrl+Shift+T` | `⌘+Shift+T` |
| Go to terminal 1–9 | `Ctrl+1` … `Ctrl+9` | `⌘1` … `⌘9` |
| Next / previous terminal | `Ctrl+Tab` / `Ctrl+Shift+Tab` | same |
| Edit current terminal | `F2` | `F2` |
| Change layout | `Ctrl+Shift+L` | `⌘+Shift+L` |
| New incognito terminal | `Ctrl+Shift+N` | `⌘+Shift+N` |
| Go to a terminal by name | `Ctrl+Shift+K` | `⌘K` |
| Bigger / smaller / normal text | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | `⌘=` / `⌘-` / `⌘0` |
| Copy / paste | `Ctrl+Shift+C` / `Ctrl+Shift+V` | `⌘C` / `⌘V` |

## Build from source

Requirements: Node.js 20.19+ or 22.12+, and a C++ toolchain for [`node-pty`](https://github.com/microsoft/node-pty) (Linux: `gcc`, `make`, `python3`; macOS: Xcode Command Line Tools; Windows: Visual Studio Build Tools).

```bash
git clone https://github.com/ryaleason/atriumshell.git
cd atriumshell
npm install        # also rebuilds node-pty for Electron
npm run dev        # start with hot reload
```

Build an installable app:

```bash
npm run dist:linux   # AppImage and .deb in release/
npm run dist:mac     # .dmg
npm run dist:win     # NSIS installer
```

## Where your data lives

Everything stays on your computer, in the app's data folder:

- Linux: `~/.config/atriumshell/`
- macOS: `~/Library/Application Support/atriumshell/`
- Windows: `%APPDATA%\atriumshell\`

| File or folder | What it holds |
| --- | --- |
| `workspace.json` | Terminals, groups, layout and settings |
| `scrollback/` | The saved output of each terminal |
| `resume.json` | What was running in each terminal, to start it again |
| `accounts/` | Sign-ins of your extra AI accounts. Treat this folder like a password file. |

Every shell started by Atriumshell gets `ATRIUMSHELL=1` and `ATRIUMSHELL_TERMINAL_ID` in its environment, so your scripts can tell where they are running.

## Project layout

```
src/
  main/       Electron main process: window, pseudo-terminals (node-pty), saving the workspace
  preload/    The small, typed API the window is allowed to call
  renderer/   React UI: sidebar, header, terminal views (xterm.js), edit dialog
  shared/     Types shared by all three
```

## Roadmap

- [ ] An `atriumshell.yml` you can commit to a repo
- [ ] Search in terminal output
- [ ] Custom themes and fonts
- [ ] Bringing programs back on macOS and Windows
- [ ] Removing a saved AI account from the app
- [ ] Signed release builds for macOS and Windows

## Contributing

Issues and pull requests are welcome. Run `npm run typecheck` before opening a pull request.

## License

[MIT](LICENSE)
