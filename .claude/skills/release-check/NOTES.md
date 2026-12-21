# release-check: notes

What the harness (`run.mjs`) relies on, and what it took to find out.

## Isolation

- **Per-user runtime files.** The product picks its per-user root in this order:
  1. `AIDEMD_HOME`, when it is set, non-empty and absolute. This works on every OS, and the value is the root itself.
  2. Otherwise, on Windows, `<os.homedir()>\.aidemd`.
  3. Otherwise the per-OS default: `~/Library/Application Support/aidemd` on macOS, and `$XDG_STATE_HOME/aidemd` or `~/.local/state/aidemd` on Linux.

  Windows no longer reads `%LOCALAPPDATA%`. The Claude desktop app is an MSIX package, and MSIX quietly redirects `%LOCALAPPDATA%` writes into `Packages\Claude_<id>\LocalCache\Local`. Desktop-app sessions and terminal sessions therefore ended up with separate roots.

  The harness sets `AIDEMD_HOME=<tmp>\aidemd-home` for every AIDE process it starts: the CLI, the MCP server, hooks and `claude -p`. It overrides nothing else. This also isolates macOS, which the old variables could not. The MCP server passes its env on to the detached observer it spawns, and the hook resolves the same root. The product never runs its legacy-root move while `AIDEMD_HOME` is set, so the main checks cannot touch a real `%LOCALAPPDATA%\aidemd`.
- **npm global prefix.** `aidemd-mcp init` runs `npm root -g` (`checkGlobalPackage`) and, if the package is missing there, runs `npm i -g @aidemd-mcp/aidemd-mcp` from the registry. To keep that away from the real global install, every AIDE process gets `npm_config_prefix=<tmp>/prefix`. `npm root -g` then points at the temp prefix, which already has the packed build, so init installs nothing. Check 3.init asserts that no "Installing … globally" line appears.
- **npm install itself** runs with the normal env and only `--prefix`. npm's cache lives under `%LOCALAPPDATA%\npm-cache`, and overriding it would download every dependency again.
- **Windows prefix layout.** `npm i -g --prefix P` puts the shims in `P` itself, not `P\bin`, and the package in `P\node_modules\@aidemd-mcp\server`.
- **The parent session's env leaks in.** When the harness runs inside Claude Code, `CLAUDE_PROJECT_DIR` (and `CLAUDECODE` etc.) are already set. The hook gives `CLAUDE_PROJECT_DIR` priority over the input's `cwd`, so a leaked value would file presence under this repo's key. The harness strips these, plus any `AIDEMD_HOME` from the shell, from the base env. It sets `CLAUDE_PROJECT_DIR` to the test project only for hook calls.
- **The real observer's port is whatever its record says.** It is not always 24680: the port list falls through to 24681 and on when 24680 is taken, and on 2026-11-26 the real observer was on 24681 while 24680 was free, so the test observer correctly took 24680 and a check that assumed "24680 = real" failed. The harness reads the port from the real record (`realPort`), falls back to 24680 only when no record is readable, and treats a port as the real observer's only while that port is actually listening.
- **Observer port.** With the real observer on 24680, the isolated observer finds no record in the temp AIDE root, walks the port list and binds 24681. `takeOver` finds observers only through the root's record, so it can never ask the real one to shut down. At the end the harness stops the observer by the pid in the temp `observer.json`. It refuses if that pid or port matches the real observer.
- **Headless sign-in.** The desktop app's terminal panel and the agent's own shell both report "this login reached its time limit" for `claude -p`. Run the headless checks from a standalone terminal after `claude auth login` (or with `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`).

## Real roots (check 9.real)

- **`REAL_AIDE_ROOT`** is the shell's `AIDEMD_HOME` when it is absolute, else `%USERPROFILE%\.aidemd` on Windows, else the per-OS default. On Windows the harness also watches **`REAL_LEGACY_ROOT`**, which is `%LOCALAPPDATA%\aidemd` as this shell sees it.
- **Before and after the run**, the harness records:
  - `npm ls -g`;
  - the pid listening on 24680, from `netstat`;
  - for each real root, its `observer.json` (mtime, hash, pid) and any `rc-project-*` folders.

  The real observer is judged by the new root's record, or by the legacy root's when the new root has none. The baseline records which one it used.
- **9.real asserts** that:
  - `npm ls -g` and the 24680 listener pid are unchanged;
  - both roots' `observer.json` files are unchanged;
  - neither root holds a folder with the test project's key.

  Other projects' presence files change all the time from live sessions, so the check looks only for the test key.
- **It never passes blind.** On 2026-11-25 a run from the Claude desktop app's terminal panel printed `observer pid none` while the real observer was listening on 24680. That observer had been started inside the app, so the MSIX redirect kept its record in the app's private AppData, where a standalone shell cannot read it. 9.real now FAILS whenever 24680 is listening (before or after the run) and neither root has a readable record. The message names both paths and the likely cause: an observer started inside the desktop app by a version from before `AIDEMD_HOME` keeps its record in the app's private AppData. The fix is to run the check from inside the app, or to restart that observer after upgrading.

## Session identity in the simulated checks

- Outside Claude Code no Claude process is an ancestor of the MCP server, so the server cannot find its conversation by `CLAUDE_PID`. The simulated checks start each server with `CLAUDE_CODE_SESSION_ID` set to the Claude id their hooks use, which is the fallback the server takes; 6s.session asserts begin wrote into the log the session-start hook opened. The harness strips `CLAUDE_PID` and `CLAUDE_CODE_SESSION_ID` from every child env, so a parent Claude Code session never leaks into the test.
- The legacy `%LOCALAPPDATA%\aidemd` carry was retired (it had its own check, 10.move); the old root stays in the real-roots guard only, so the run still proves it is never written.

- **Reaching outside the desktop app from its shell.** Every process the Claude desktop app starts runs inside its MSIX package, so its `%LOCALAPPDATA%` reads and writes go to the package's private copy. To see what a standalone terminal sees, launch a script through `explorer.exe` (`cmd /c start "" explorer.exe <script.cmd>`) and have it write its result to a non-AppData path (e.g. under the repo). Verified 2026-11-25: such a script saw no observer record under the real `%LOCALAPPDATA%`, and read a file the app had written to `%USERPROFILE%`, confirming the profile folder is not redirected.

## CLI facts

- `aidemd-mcp --help` is not a command. Any unknown first argument starts the MCP stdio server, which then waits on stdin. Use `aidemd-mcp sync --help` instead: it prints `Usage:` and exits 2 by design.
- `init` always prints the SETUP INCOMPLETE block, because brain wiring and IDE are always deferred. So "idempotent" is checked with a file-hash snapshot before and after the second run, not from the output.
- Brain wiring without an agent: in `.aide/config/brain.aide`, replace the bare `-` (YAML null) last entry under `mcpServerConfig.args` with the vault path, then run `aidemd-mcp sync`. After that, `aide_info` reports `brain.status: ok`. The board needs the `kanban:` field's `  path:` filled too (the vault joined with `kanban`); the harness does that and seeds a board with an active sprint: `sprints/rc-sprint.md`, a task and a broken note in `board/todo/`, and a task in `backlog/`, all under `<vault>/kanban/release-check/`. Sessions report no brain folder, and 8.page asserts `/api/projects/<key>/status` shows the board available with the sprint's task only, and that the backlog view lists all three.
- The hook needs only `session_id`, `hook_event_name` and `cwd` (or `CLAUDE_PROJECT_DIR`). A PostToolUse for any tool whose name ends in `__aide_orchestration_begin` or `__aide_session_event` links the presence when `tool_response` contains `[observer-session <id>]`, whatever its shape. A hook whose ping finds no observer starts the page itself (detached), so the first SessionStart of a run starts the test observer; teardown stops it by the pid in the temp root's `observer.json`. Each hook call takes about 300–400 ms through the `.cmd` shim.

## Previous release and former name

- The upgrade check (11.*) installs the newest version of `PREV_PKG`, which defaults to the current package. For 0.21.0, the first release under `@aidemd-mcp/aidemd`, it was `@aidemd-mcp/server`; set `AIDE_RC_PREVIOUS_PKG` (and `AIDE_RC_PREVIOUS`) to test an upgrade from a project made under the old name.
- Never use `@aidemd-mcp/server@0.20.6` as the previous release: it was built from the 0.21.0 source, so its own `init` runs `npm i -g @aidemd-mcp/aidemd` and npm refuses (EEXIST), because 0.20.6 itself owns the `aidemd-mcp` and `aidemd` commands. Seen 2026-11-29; `AIDE_RC_PREVIOUS_PKG=@aidemd-mcp/server AIDE_RC_PREVIOUS=0.20.5` is the old-name upgrade that works.
- 0.25.0 was the first release under `@aidemd-mcp/aidemd-mcp` and was checked against `@aidemd-mcp/aidemd` as the previous release. From 0.25.1 on, `PREV_PKG` defaults to the current package again; set `AIDE_RC_PREVIOUS_PKG=@aidemd-mcp/aidemd` to test an upgrade from a project made under the old name.
- 11.former installs the most recent former name, `@aidemd-mcp/aidemd` (newest), into its own prefix, only so the packed `init` finds the former package owning the command and refuses. The former package's own `init` is never run there. The packed `init` runs from the packed build installed into an npx-style folder (`former-npx/_npx/rc`), the way a former-only user runs it. Since 0.26.1 a server running from a global-style install proves itself installed without asking npm, so running it from `PKG_DIR` (which is global-style) would skip the former-package check this case tests.

## Simulated vs headless agent

- Checks 6s/7s/8 drive the packed server over MCP stdio (newline-delimited JSON-RPC) and make the same hook calls Claude Code would make. They are deterministic and need no login, so they always run. The MCP server is launched as `node <prefix>/node_modules/@aidemd-mcp/aidemd/dist/index.js`, which is the same entry the shim runs. The shim itself is checked in 2.resolve. Launching through the shim would leave a `cmd.exe` wrapper that is harder to stop.
- Checks 6h/7h run real `claude -p` sessions with `--strict-mcp-config --mcp-config <project>/.mcp.json --setting-sources project,local`. That means only the test project's MCP servers load (never a user-scope `brain` pointing at the real vault), and none of the user's own hooks or plugins run. The prompt goes in on stdin to avoid `cmd.exe` quoting.
- **2026-12-01:** typing `/aide` loads the `aide` skill, never a command file of the same name (Claude Code gives the skill precedence). 7h.halt failed on 0.23.0's skills because the observer-first rule sat in that command file; it now runs three times, since the order is the agent's judgment. 13.seed tests a guide the release changed, so the previous release's text must answer `seed-change`.
- **Validated 2026-11-25:** `claude -p` runs fine with `AIDEMD_HOME` set, and 6h/7h passed end to end: run1 about 55 s, the HALT run about 28 s, the approve run about 29 s, roughly 3.7 minutes for the whole check. When the CLI is not signed in, the preflight turns that into SKIP. The preflight (6h.preflight) only checks that `claude -p` runs with `AIDEMD_HOME` set. Claude Code does not read that variable, so the old fallback for a `LOCALAPPDATA` override that broke Claude Code is gone.

## Known product findings

- None open. The MCP `serverInfo` version that was hard-coded as `"0.2.0"` is fixed; 2.serverInfo passes.

## Running in CI (Pre-release workflow)

- `.github/workflows/pre-release.yml` runs the hook speed test and this harness (`--keep --skip-build`, plus `--no-claude` when the `CLAUDE_CODE_OAUTH_TOKEN` secret is missing) on `windows-latest` and `ubuntu-latest`, started by hand. Added 2026-12-07 because the dev machine is rarely quiet enough for the speed test.
- GitHub sets `CI=true` and `GITHUB_ACTIONS=true`. The product's telemetry treats either as a CI run (off, no notice), which would change what checks 14.* see, so `BASE_ENV` drops every marker in `detectCi`'s list. Keep the two lists in step.
- On a runner nothing real exists to protect: no global AIDE install, no observer, no per-user folders. 9.real still runs and should pass trivially.
- On Linux the real-observer port probe is skipped (`netstat` is read on Windows only), so `listenPid` is always null there.
- A Windows runner's `TEMP` is an 8.3 short path (`C:\Users\RUNNER~1\...`), while `where` and npm report the long form (`runneradmin`), so 2.resolve failed on the first CI run. `ROOT` is now built from `realpathSync.native(tmpdir())`.
- Windows runners check out with `core.autocrlf=true` by default, which turns LF fixtures into CRLF and fails the byte-exact tests; both workflows set `core.autocrlf false` before checkout.

## Boot matrix (section 16)

- Each scenario lives under `boot-matrix/<id>/`: the project (`<id>-app`, so its note is `projects/<id>-app.md`), its own `vault` and its own `aidemd-home`. The packed `init` creates the machine id in that home; scenarios 2 and 3 delete it or overwrite it after init. Scenarios share nothing, so they run side by side (`AIDE_RC_BOOT_CONCURRENCY`, default 3) without the one-open-session guard colliding; `AIDE_RC_BOOT_ONLY=bm.04,bm.08` runs a subset.
- The brain is wired by hand, as in 3.wire, so the vault is never seeded by the config flow. Each scenario seeds the project-note guide (`projects/guide/project-note.md`) and, unless the case is "no index", the projects index from the project's own `brain.aide` sections (`project-note`, `projects-hub`), the same text the config flow would write. No kanban index is seeded: the boot's board step finds none and goes on, which keeps each boot short.
- Each scenario's hooks start their own observer in its own home; the scenario stops it by the pid in that home's `observer.json`, never a pid or port of the real observer. The port list has ten ports, so do not raise the concurrency far.
- The boot gets `ALLOWED_TOOLS` plus `Bash(date:*)` (the guide stamps `created`/`updated` from the clock) and `Bash(git remote:*)`, `Bash(git config:*)` (the guide matches a note by the repo). Questions the boot asks with `AskUserQuestion` are denied in `-p`, so the agent asks in its reply; the follow-up runs (9, 10) answer with `--resume <session id>`.
- The system scenarios copy `../aidemd-suite` beside this repo into the scenario folder (never the original); when it is not checked out (CI), they write a minimal system fixture with the same key.
- Notes are parsed with the repo's own `yaml` package, so the harness needs the repo's `node_modules` (it has them after the build).

## Observer commands (section 15)

- They use their own AIDE root (`aidemd-home-observer`) and a free port named by `AIDE_OBSERVER_PORT`, apart from the observer the session-start hook started, and run from a project folder (`rc-project-observer`). The temp root holds every AIDE root the test uses, so a command run from the temp root itself runs from a folder that contains its AIDE folder: until 0.26.2 `observer start` refused that (the "runtime folder lies inside the project root" guard), which is how a start from a home folder failed. `15.home` covers that case on purpose.
