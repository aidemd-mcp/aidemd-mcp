/** A required section that is read at runtime from the brain config; it is never written into the brain. */
type LiveSectionEntry = {
	marker: string;
	field: string;
	purpose: string;
	role: "live";
};

/** A required section whose body is written into the brain at setup, at the brain-relative `seedPath`. */
type SeedSectionEntry = {
	marker: string;
	field: string;
	purpose: string;
	role: "seed";
	seedPath: string;
};

/** One required body section of the brain config: live entries carry no `seedPath`, seed entries always do. */
export type BrainSectionContractEntry = LiveSectionEntry | SeedSectionEntry;

/**
 * The one published source of the brain config's required-section contract.
 * The parser enforces it, provisionBrain's repair draws from it, and agents
 * read it through `aide_init`'s brain config step. The array order is the
 * required body order. Adding a required section is one appended entry here
 * plus the matching block in the bundled template; existing entries never
 * reorder.
 */
const brainContract = [
	{
		marker: "orientation",
		field: "orientation",
		purpose:
			"Runtime briefing aide_brain returns when an agent reaches for the brain: which tools reach it and which entry points to start from.",
		role: "live",
	},
	{
		marker: "config",
		field: "config",
		purpose:
			"Backend-specific wiring and seeding flow the brain config runs: fill unwired launcher slots, run sync, then seed the brain.",
		role: "live",
	},
	{
		marker: "playbook-index",
		field: "playbookIndex",
		purpose:
			"Coding-playbook index seeded into the brain; routes each task to the playbook sections that apply.",
		role: "seed",
		seedPath: "coding-playbook/coding-playbook.md",
	},
	{
		marker: "study-playbook",
		field: "studyPlaybook",
		purpose:
			"Playbook navigation guide the study-playbook skill sends agents to before they write or review code.",
		role: "seed",
		seedPath: "coding-playbook/study-playbook.md",
	},
	{
		marker: "update-playbook",
		field: "updatePlaybook",
		purpose:
			"Playbook maintenance guide the agent follows when conventions are added, changed, or removed.",
		role: "seed",
		seedPath: "coding-playbook/update-playbook.md",
	},
	{
		marker: "research-index",
		field: "researchIndex",
		purpose:
			"Research index seeded into the brain; domain research is filed under it by domain, and it names how to reach and write research, where entries are filed, and where the research rubric and the research template live.",
		role: "seed",
		seedPath: "research/research.md",
	},
	{
		marker: "kanban-index",
		field: "kanbanIndex",
		purpose:
			"Kanban index the kanban skill sends agents to first: the per-project folders (one tasks folder, each task carrying its status, beside sprints and epics), the task format, priorities, project linking, the cleanup rules, how to reach the tasks, and a link to each operation's guide.",
		role: "seed",
		seedPath: "kanban/kanban.md",
	},
	{
		marker: "kanban-create",
		field: "kanbanCreate",
		purpose:
			"Kanban guide for creating a task: gather its details, propose its status, sprint and epic, then write it.",
		role: "seed",
		seedPath: "kanban/guide/create.md",
	},
	{
		marker: "kanban-work",
		field: "kanbanWork",
		purpose:
			"Kanban guide for working a task: pick it, plan, implement, test and self-review it behind the user's approval gates.",
		role: "seed",
		seedPath: "kanban/guide/work.md",
	},
	{
		marker: "kanban-manage",
		field: "kanbanManage",
		purpose:
			"Kanban guide for viewing the project's tasks by status and sprint, applying the cleanup rules, and changing tasks.",
		role: "seed",
		seedPath: "kanban/guide/manage.md",
	},
	{
		marker: "kanban-move",
		field: "kanbanMove",
		purpose:
			"Kanban guide for setting the current session's task to a named status.",
		role: "seed",
		seedPath: "kanban/guide/move.md",
	},
	{
		marker: "kanban-complete",
		field: "kanbanComplete",
		purpose:
			"Kanban guide for setting the current session's task to In Review, or to Done.",
		role: "seed",
		seedPath: "kanban/guide/complete.md",
	},
	{
		marker: "kanban-stash",
		field: "kanbanStash",
		purpose:
			"Kanban guide for saving the session's changes, decisions, open questions and remaining work into the current task.",
		role: "seed",
		seedPath: "kanban/guide/stash.md",
	},
	{
		marker: "kanban-review",
		field: "kanbanReview",
		purpose:
			"Kanban guide for reviewing the current task's changes and running the fix cycle when changes are requested.",
		role: "seed",
		seedPath: "kanban/guide/review.md",
	},
	{
		marker: "kanban-plan-sprint",
		field: "kanbanPlanSprint",
		purpose:
			"Kanban guide for planning a sprint: name it with its goal and dates, and tag the tasks it will hold.",
		role: "seed",
		seedPath: "kanban/guide/plan-sprint.md",
	},
	{
		marker: "kanban-start-sprint",
		field: "kanbanStartSprint",
		purpose:
			"Kanban guide for starting a planned sprint: it marks the sprint active, then sets its Backlog tasks to Todo; other active sprints don't block it.",
		role: "seed",
		seedPath: "kanban/guide/start-sprint.md",
	},
	{
		marker: "kanban-close-sprint",
		field: "kanbanCloseSprint",
		purpose:
			"Kanban guide for closing an active sprint or archiving one: unfinished tasks go to the sprint the user names or none, keeping their status, done tasks are archived, and the sprint is marked closed last; a closed or never-run planned sprint can be archived.",
		role: "seed",
		seedPath: "kanban/guide/close-sprint.md",
	},
	{
		marker: "kanban-epic",
		field: "kanbanEpic",
		purpose:
			"Kanban guide for creating or editing an epic, changing which tasks belong to it, and marking it done.",
		role: "seed",
		seedPath: "kanban/guide/epic.md",
	},
	{
		marker: "research-rubric",
		field: "researchRubric",
		purpose:
			"Research rubric seeded into the brain: the eight weighted dimensions the research scorer grades, each scored 1 to 10 against its anchors, the confidence formula and the trusted, usable and draft tiers.",
		role: "seed",
		seedPath: "research/rubric.md",
	},
	{
		marker: "research-template",
		field: "researchTemplate",
		purpose:
			"Research template seeded into the brain: the frontmatter and sections every research entry carries, from the questions set at capture through the sources and the confidence rationale.",
		role: "seed",
		seedPath: "research/template.md",
	},
	{
		marker: "projects-hub",
		field: "projectsHub",
		purpose:
			"Projects index seeded into the brain only when it has none: one line per project linking its project page; an existing index is kept exactly as the user keeps it.",
		role: "seed",
		seedPath: "projects/projects.md",
	},
	{
		marker: "project-note",
		field: "projectNote",
		purpose:
			"Project-page guide seeded into the brain: what a project's page records, its folder on each machine keyed by machine id, its kanban tag and its place in a system among them, and how its one line in the projects index is added.",
		role: "seed",
		seedPath: "projects/guide/project-note.md",
	},
] as const satisfies readonly BrainSectionContractEntry[];

export default brainContract;

/** Camel-case field name of a required section, derived from the contract. */
export type BrainSectionField = (typeof brainContract)[number]["field"];

/** Kebab-case marker name of a required section, derived from the contract. */
export type BrainSectionMarker = (typeof brainContract)[number]["marker"];
