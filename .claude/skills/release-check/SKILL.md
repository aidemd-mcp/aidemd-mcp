---
name: release-check
description: >
  Pre-release end-to-end test for this repo (@aidemd-mcp/aidemd-mcp) only. Packs
  the build exactly as it would publish, installs it into a throwaway project
  under a temp npm prefix, and checks `aidemd-mcp init`, an upgrade of a
  project set up by the previous release, the hooks merge, the
  hook command, the observer (port list, HALT, end-session, page) and headless
  `/aide` sessions — isolated from the real global install, the real observer
  and the real per-user app data. Run it before every publish, when the user
  asks to test a change before release, or when they type /release-check. Not
  shipped and not installed into host projects.
---

# release-check — test the package before it ships

The harness is `run.mjs` beside this file. What it relies on, and why, is in `NOTES.md`; read it when a check fails or the environment looks different.

## Run it

**For a release, run it in CI:** push the commit, then `gh workflow run pre-release.yml --ref main` and `gh run watch`. The Pre-release workflow (`.github/workflows/pre-release.yml`) runs the hook's speed test and this harness on fresh Windows and Linux runners and uploads each `release-check-<os>` folder (output, `report.json`, logs) as an artifact. The headless sessions run there only when the repository secret `CLAUDE_CODE_OAUTH_TOKEN` is set; otherwise they SKIP. The harness strips CI markers (`CI`, `GITHUB_ACTIONS` and the rest of the product's CI list) from every child's env, so the product behaves as on a user's machine.

**Locally**, to try a change before it is pushed:

1. Make sure the working tree holds what the release would ship (built from the current source; `npm run build` is part of the run).
2. Run, in the background (it takes ~2 minutes, longer with the headless sessions):

   ```
   node .claude/skills/release-check/run.mjs --keep
   ```

   Flags: `--keep` keeps the temp folder for inspection (always print its path to the user); `--skip-build` reuses `dist/`; `--no-claude` skips the headless `claude -p` sessions.
3. Read the PASS / FAIL / SKIP table it prints and `report.json` in the temp folder. Exit code 0 means every check that ran passed.

## What it checks

- **Pack and install:** the `.tgz` `npm pack` produces, installed into a temp npm prefix that every test process sees first on PATH; the CLI and `aide_info` report the packed version; the MCP handshake reports it too.
- **Fresh project:** `aidemd-mcp init` writes the `aide` and `brain` MCP entries, AIDE's five hook entries in `.claude/settings.local.json` (each `node "<installed entry>" hook`, SessionEnd with `"timeout": 10`, nothing in `.claude/settings.json`, the local file ignored by git) and the `aide-observer` skill, installs nothing globally, and a second run changes no file. The brain is wired to a temp vault the same way `/aide:brain config` does it.
- **Existing settings:** a user's own `.claude/settings.json` (comments, a user hook, another key) is left byte-identical while the hooks land in the local file; one still holding the previous release's AIDE hooks is left untouched with the `/aide:upgrade` follow-up, and `aide_info` lists `hooks`; a malformed one gets `[skipped-malformed]`.
- **Hook:** `aidemd-mcp hook` for each hook event exits 0, prints nothing, moves presence working → linked → waiting → ended, opens the conversation's session log with `started` by the hook and closes it with `closed` by its end hook, and writes nothing into the project.
- **Observer, simulated agent (no login needed):** drives the packed server over MCP stdio — `aide_orchestration_begin` answers clean in the log the session-start hook opened, the session links, the page the hook started answers on a port other than the real observer's, the retired `aide_observer_*` tools are not listed; a second open conversation makes begin HALT naming it (one `halted` line), `aide_session_end` closes it (and refuses the caller's own conversation), and the next report is clean; the page and JSON API answer with liveness states and refuse a missing token; the board shows only the active sprint's tasks, and the backlog, epics and roadmap answer, with a broken note listed as unreadable.
- **Headless `/aide` sessions:** real `claude -p` runs in the test project, loading only its own MCP servers and settings: one plain boot (begin first and once, clean), then a HALT against an open conversation (no boot, no close, three runs), then an approved close followed by a clean report. These need a signed-in Claude CLI; when it is not signed in they SKIP — say so plainly, never as a pass.
- **Boot matrix:** real headless `/aide` boots, three at a time, each in its own project, vault and `AIDEMD_HOME`, from fifteen seeded states: a brain config missing the project-note sections, a missing or broken machine id, every state of the project's note and the projects index, a system note with this machine's folder, without it, missing, pointing at a missing folder, at another system or at no system (asking once and, on the resumed answer, recording the folder), a project that is itself a system, and a fresh project whose note waits for the first boot. Each asserts the tool calls and the vault notes and files left behind. Like the headless sessions, they SKIP without a signed-in Claude CLI.
- **Former package only:** with just `@aidemd-mcp/server` (the package's former name) in its own temp prefix, the packed `init` exits 1 with the refusal naming that package and `npm i -g --force <package>`, advises no uninstall, and leaves the project and that prefix unchanged. Offline, it SKIPs.
- **Upgrade from the previous release:** the latest published version (or `AIDE_RC_PREVIOUS=<x.y.z>`) is installed into its own temp prefix and sets up a project with its own `init`; the packed server then runs the `/aide:upgrade` path on it — `aide_info` and the `aide_upgrade` summary find the drift, every package-owned category is applied (mcp, brain and ide are left to the interactive flow) — and afterwards nothing is outdated, the previous release's hooks have moved from `.claude/settings.json` to `.claude/settings.local.json`, every reference page is byte-identical to the shipped one, and the user's own files (a spec, code, `package.json`, the brain config, the session record) are unchanged. Offline, it SKIPs.
- **Spec approval, move and discard:** through the packed server, in a project of its own — new specs start proposed and are marked by `aide_discover`, no plan beside a proposed spec, no approval below an unapproved parent, a parent back to proposed leaves its child approved; a move preview changes nothing and the confirmed move corrects scopes and returns specs to proposed; both tools refuse a folder with code at any depth, changing nothing; a file that appears after a discard listing stops the discard and is kept.
- **Scaffold fields and seeded notes:** `aide_scaffold` writes the fields passed exactly, sets its own starting values, requires none and never overwrites; `aide_upgrade`'s `seedText` preview tells the current seed, an older one and a user-edited note apart and writes nothing.
- **Usage telemetry:** each in its own temp `AIDEMD_HOME`. A non-interactive `init` prints no notice and enrols nothing; `aidemd-mcp telemetry status` says it would not send and writes nothing, and an unknown subcommand exits 1; `DO_NOT_TRACK=1` and `AIDEMD_TELEMETRY_DISABLED=1` seen by the CLI are saved as off with the switch named, and a following piped `telemetry on` is refused and leaves it; a `telemetry.json` that exists but is not JSON makes `status` say it would not send because the file could not be read, name `aidemd-mcp telemetry on`, and leave the file as it was; the packed server's stdout carries only JSON-RPC, and its one tally file holds only `{tool}` and `{agent}` lines, with an unknown tool written as `unknown` and this client counted as `other`; the test observer's usage checks recorded no notice and handled no day, so nothing was sent. A TTY can't be faked, so the interactive notice is covered by the unit tests only.
- **Observer commands and upgrade:** in their own AIDE root, on a free port named by `AIDE_OBSERVER_PORT`, run from a project folder. An unknown command word (`view`, `restart`) exits 1 with the command list and starts no server; `observer start --detach` prints the link, exits 0 and leaves the packed version answering on that port; a second start starts nothing and says it is already running; `observer scan` lists that port first as the recorded observer with its version and pid; `observer stop` stops it and keeps the record, and a second stop says not running; the next start, without the port variable, reuses the last port and token; a start run from a home-like folder that holds the AIDE folder starts and prints the home link; `upgrade --to <previous> --in-place` with no observer running installs into its own prefix, reports the version and starts no observer. Offline, the upgrade case SKIPs with the previous release.
- **Your setup untouched:** the real global install, the real observer's record and port, and both real per-user folders (`AIDEMD_HOME` or `%USERPROFILE%\.aidemd`, and the old `%LOCALAPPDATA%\aidemd`) are snapshotted before and after and must match. If port 24680 is listening but no observer record can be read, the check fails rather than passing blind.

## Rules

- Never run it against, or let it modify, the real global npm install, the real observer, the real per-user app data or the user's brain vault. If a check would need that, stop and tell the user.
- A FAIL is reported to the user with its evidence and fixed through the normal path (code through `/aide`, prose directly). Never patch the harness to make a product defect pass.
- When a check proves wrong or the environment changes, fix `run.mjs` and record what you learned in `NOTES.md`.
- When a release adds or changes user-facing behaviour, add a check for it here in the same piece of work.
- A release ships only when every check that ran passes. Headless SKIPs must be named in the release report; run them from a signed-in terminal before publishing when the change touches the boot, the skills or the hooks.
