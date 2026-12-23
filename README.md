# AgentDeck

**A terminal workspace for people who run many AI agents and dev servers at once.**

You have two Claude Code sessions open, one for your project and one for system chores, plus an `npm run dev` and a shell. They all look the same, so sooner or later you type a project prompt into the wrong agent.

AgentDeck puts every terminal in one window and gives each one a **name, color and icon** you can't miss. The active terminal's identity is shown in a big colored header, in the sidebar, and even in the cursor color.

## Features

- **Named, colored terminals.** Name every terminal (`Claude · Project`, `Claude · Ops`, `Dev server`) and pick a color and icon. Double-click a name in the sidebar to rename it.
- **Startup folder and command.** Each terminal opens in its own folder and can run a command on start, such as `claude` or `npm run dev`. It runs inside your normal shell, so the shell stays open when the command ends.
- **Nothing lost on close.** Your terminals, their order, layout and settings come back the next time you open AgentDeck. Each terminal's recent output (last 2,000 lines) is saved too and shown again above the new prompt.
- **Programs come back.** In a terminal without a startup command, whatever was running when you closed AgentDeck starts again: AI agents (`claude`, `agy`, `opencode`) continue their latest conversation with `--continue`, editors, monitors and dev servers simply run again, and anything else is typed at the prompt for you to confirm with Enter. (Linux for now.)
- **Session files.** Save everything (terminals, settings, output, running programs) to one `.agentdeck` file with the save button on the left rail, optionally encrypted with a password. Open it again, on this computer or another, with the open button or by double-clicking the file: it comes back as a new group next to what is already open. The format is documented in [docs/session-format.md](docs/session-format.md).
- **Claude conversations resume.** A terminal that runs `claude` owns one conversation: AgentDeck starts it with `--session-id` and reopens it with `--resume` after a restart, so two Claude terminals in the same folder never swap conversations. Commands that already pass `--resume`, `--continue` or `--session-id` are left as they are.
- **Activity status.** A pulsing dot means a terminal is printing output right now (an agent is working). A yellow dot means it finished while you were looking at another terminal.
- **Keyboard first.** Switch, create and edit terminals without the mouse.
- **Layouts.** Show one terminal at a time, or several at once as a grid (up to 3 per row, scrolling down when there are more), side by side or stacked. Each visible terminal gets its own card with its name and color; double-click a card's title to focus it alone. The terminal list can be hidden to give the grid more room.
- **Resizable cards.** Drag the gaps between cards to make one terminal bigger. Double-click a gap to make them equal again.
- **Groups.** Sort terminals into groups (one per project, say) and switch between them from the menu at the top left. Terminals in other groups keep running in the background.
- **Notifications.** Get a desktop notification when a terminal that worked for a while goes quiet (it finished, or it is waiting for you) while you look at another terminal or another app. On by default for Claude terminals, a checkbox for any terminal.
- **Open the dev server in one click.** When a terminal prints a local address such as `http://localhost:5173`, a button to open it in your browser appears next to it.
- **Light and dark mode**, or follow the system theme. Switch with the sun/moon button on the left rail.
- **Drag to reorder** terminals in the sidebar.
- Links in the terminal open in your browser.

## Keyboard shortcuts

| Action | Linux / Windows | macOS |
| --- | --- | --- |
| New terminal | `Ctrl+Shift+T` | `⌘+Shift+T` |
| Go to terminal 1–9 | `Ctrl+1` … `Ctrl+9` | `⌘1` … `⌘9` |
| Next / previous terminal | `Ctrl+Tab` / `Ctrl+Shift+Tab` | same |
| Edit current terminal | `F2` | `F2` |
| Change layout | `Ctrl+Shift+L` | `⌘+Shift+L` |
| Copy / paste | `Ctrl+Shift+C` / `Ctrl+Shift+V` | `⌘C` / `⌘V` |

## Install from source

Requirements: Node.js 20 or newer, and a C++ toolchain for [`node-pty`](https://github.com/microsoft/node-pty) (Linux: `gcc`, `make`, `python3`; macOS: Xcode Command Line Tools; Windows: Visual Studio Build Tools).

```bash
git clone <this repo>
cd agentdeck
npm install        # also rebuilds node-pty for Electron
npm run dev        # start with hot reload
```

Build an installable app:

```bash
npm run dist:linux   # AppImage and .deb in release/
npm run dist:mac     # .dmg
npm run dist:win     # NSIS installer
```

## Where settings live

The workspace is saved as JSON in the app's data folder:

- Linux: `~/.config/agentdeck/workspace.json`
- macOS: `~/Library/Application Support/agentdeck/workspace.json`
- Windows: `%APPDATA%\agentdeck\workspace.json`

Every shell started by AgentDeck gets `AGENTDECK=1` and `AGENTDECK_TERMINAL_ID` in its environment, so your scripts can tell where they are running.

## Project layout

```
src/
  main/       Electron main process: window, pseudo-terminals (node-pty), saving the workspace
  preload/    The small, typed API the window is allowed to call
  renderer/   React UI: sidebar, header, terminal views (xterm.js), edit dialog
  shared/     Types shared by all three
```

## Roadmap

- [ ] An `agentdeck.yml` you can commit to a repo
- [ ] Smarter agent status: detect when Claude Code or another agent is waiting for input
- [ ] Search in terminal output
- [ ] Custom themes and font settings
- [ ] Signed release builds for macOS and Windows

## Contributing

Issues and pull requests are welcome. Run `npm run typecheck` before opening a pull request.

## License

[MIT](LICENSE)
