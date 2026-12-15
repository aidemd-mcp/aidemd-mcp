# Shipping a new agent or skill

Read this before adding an agent or skill that AIDE installs into host projects. Registering one by this recipe is a mechanical change: the main agent makes it directly and runs the listed tests, with no plan. What the agent or skill *says* is prose, edited directly as always. Anything beyond this recipe (a new install category, a change to how install copies files) is a behavior change and goes through the pipeline.

Task `build-the-shipped-agent-and-skill-lists-from-their-folders` would replace most of this recipe by building the lists from the folders.

## A new agent

1. **Write the file** at `.claude/agents/aide/<name>.md` (or `.claude/agents/kanban/` for a board agent). The frontmatter `name` equals the file name without `.md`. Pipeline agents start `aide-`; pick a name no existing agent uses (`aide-auditor` is the playbook auditor, for example).
2. **Register it** in `src/service/install/initContent/index.ts`, in two places:
   - `DOC_PATHS`: `"agents/aide/<name>": ".claude/agents/aide/<name>.md"`;
   - `AGENT_DOCS`: `{ canonical: "agents/aide/<name>", hostFilename: "aide/<name>.md" }`, placed in pipeline-phase order.

   Install, upgrade and the versions manifest all read their agent list from here. `.aide/versions.json` is generated and git-ignored; nothing else needs editing for the agent to ship.
3. **Tests:**
   - `src/service/install/initContent/index.test.ts`: the agent is readable byte for byte, its frontmatter name matches, and it sits in the intended order. Pin anything the agent's job depends on (the research scorer's test pins its `disallowedTools`).
   - `src/service/install/installAgents/index.test.ts`: add its host file to `AGENT_FILES` in registry order.
   - Run `npx vitest run src/service/install src/tools/upgrade/buildVersionsMeta` and `npx tsc --noEmit -p tsconfig.json`. The existing guard "covers every listAgents path with a package.json files entry" checks the package will include it.
4. **Docs:**
   - `.aide/docs/index.md`, the Pipeline Agents table: one row (model, phase, brain access).
   - `README.md`, the "Installs N canonical agents" line: update the count.
   - `CHANGELOG.md`, `## [Unreleased]`: a bullet saying what the agent does. A new agent needs no `[migration]` entry: the upgrade's agents category installs missing agents.
5. **If an orchestrator or skill delegates to it,** name it there by its `subagent_type` (prose).

## A new skill

1. **Write the file** at `.claude/skills/<name>/SKILL.md`, with `name` and `description` frontmatter. Every shipped skill except `aide` sets `user-invocable: false`: AIDE ships no slash commands, and no command may exist only to call a skill.
2. **Register it** in `src/service/install/initContent/index.ts`:
   - `DOC_PATHS`: `"skills/<name>": ".claude/skills/<name>/SKILL.md"`;
   - `SKILL_DOCS`: `{ canonical: "skills/<name>", hostPath: "<name>/SKILL.md" }`.
3. **Tests:** add its host path to the expected list in `src/service/install/installSkills/index.test.ts`, then run the same commands as for an agent.
4. **Docs:** `.aide/docs/index.md`, the Skills table and its skill count; `CHANGELOG.md` `## [Unreleased]`.

## Repo-only agents and skills

Something used only to develop this package (the `release-check` skill) is not registered, and `package.json`'s `files` excludes it (`"!.claude/skills/release-check"`), so it never reaches the package.

## Renaming or removing one

That leaves an old copy in every host project, so it is more than this recipe: the upgrade's retired-files handling and a CHANGELOG entry are involved. Plan it.
</content>
</invoke>
