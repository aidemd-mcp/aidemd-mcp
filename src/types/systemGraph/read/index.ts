/**
 * The types of what one read of a system specification project returns, and of what the reader's
 * helpers pass each other. They build on the public types and stay inside this program: none of
 * them ships in the contract package.
 */
import type { ChannelPort, ComponentNode, Edge, KeyPath, Node, PublishesPort, Reference, SurfacePort, System } from "../index.js";

// The result.
/**
 * What one read returns: the graph, every issue found as one flat list, and the files it read.
 * `files` holds `.aide/system.aide` first, then every component file in the chain in code-unit path
 * order, which puts a component before its parts.
 */
export type Reading = { graph: Graph; issues: Issue[]; files: ReadFile[] };
/**
 * One file the read took in, as it was on disk: its project-relative path in `/` form and either its
 * text, exactly as read and never changed, or the error code of why it could not be read. `keyPath`
 * is the key path of the component the file belongs to, and null exactly for `.aide/system.aide`.
 * A misplaced file is not in the list; an issue names it.
 */
export type ReadFile = SourceFile & { keyPath: KeyPath | null };
/** The system specification graph: the system, its nodes, their ports and the edges between them. */
export type Graph = {
	system: SystemIntent | BrokenSystem;
	nodes: (ComponentNode | BrokenNode)[];
	ports: (SurfacePort | ChannelPort | PublishesPort)[];
	edges: Edge[];
};
/** A system read whole: its frontmatter plus one string per interaction sequence of its Strategy. */
export type SystemIntent = System & { strategy: string[] };
/** The fields of Whole other than Kept, each declared absent, so a broken element cannot carry a value nothing checked. */
type Absent<Whole, Kept extends PropertyKey> = { [Field in Exclude<Whole extends unknown ? keyof Whole : never, Kept>]?: never };
/** A system whose file breaks the format: only the mark and the sequences, nothing that was not checked. */
export type BrokenSystem = { broken: true; strategy: string[] } & Absent<System, never>;
/** A component whose file breaks the format: only its key path and the mark. */
export type BrokenNode = Node & { broken: true } & Absent<ComponentNode, "keyPath">;

// The issues: one closed list, the kind fixed by the map a rule is in.
/** What an issue about a file can name: the component, absent for `system.aide`. */
type AboutFile = { component?: KeyPath };
/** What an issue about a whole component names. */
type AboutComponent = { component: KeyPath };
/** What an issue about one provides item names. */
type AboutItem = { component: KeyPath; item: Reference };
/** What an issue about a reference names: the field it is in and the reference itself. */
type AboutReference =
	| { component: KeyPath; field: Edge["relation"]; reference: Reference }
	| { component: KeyPath; field: "deadLettersFrom"; item: Reference; reference: Reference };
/** Every rule whose issue is a broken rule, each with the fields its issue carries beyond the file and the message. */
type BrokenRuleFields = {
	"unreadable-file": AboutFile;
	"unreadable-folder": {};
	"no-frontmatter": AboutFile;
	"invalid-yaml": AboutFile;
	"invalid-field": AboutFile & { field: string };
	"component-body": AboutComponent;
	"missing-strategy": {};
	"extra-section": {};
	"misplaced-file": {};
	"invalid-folder-key": AboutComponent;
	"missing-component-file": AboutComponent;
	"nested-project": AboutComponent;
	"outside-project": AboutComponent;
	"under-queue": AboutComponent;
	"reference-to-missing-component": AboutReference;
	"reference-to-missing-item": AboutReference;
	"reference-to-wrong-type": AboutReference;
	"reference-to-own-item": { component: KeyPath; field: Edge["relation"]; reference: Reference };
	"dead-letters-from-itself": AboutItem;
	"dead-lettered-twice": AboutItem & { reference: Reference };
	"dead-letter-loop": AboutItem & { reference: Reference };
};
/** Every rule whose issue is a suspect item, each with the fields its issue carries beyond the file and the message. */
type SuspectFields = {
	"channel-never-enqueued": AboutItem;
	"channel-never-dequeued": AboutItem;
	"package-never-installed": AboutItem;
};
/** The issues of one kind: one object type per rule, with the file, the message and that rule's own fields. */
type IssueOf<Kind extends string, Fields> = {
	[Rule in keyof Fields]: { kind: Kind; rule: Rule; file: string; message: string } & Fields[Rule];
}[keyof Fields];
/** One broken rule or one suspect item; its rule settles its kind and its fields. */
export type Issue = IssueOf<"broken-rule", BrokenRuleFields> | IssueOf<"suspect", SuspectFields>;

// What the reader's own helpers pass each other.
/** One file found in the project: its text, or the error code of why it could not be read. */
export type SourceFile = { path: string; text: string } | { path: string; unreadable: string };
/** A folder under the root that the disk refused to list: its project-relative path in `/` form and the error code. */
export type UnreadableFolder = { path: string; code: string };
/** A `system.aide` or `component.aide` found where that kind of file does not belong. */
export type MisplacedFile = { path: string; type: "system" | "component"; message: string };
/** One way a file's frontmatter breaks the format; `unknown` marks a field the format does not have. */
export type FormatProblem =
	| { rule: "unreadable-file" | "no-frontmatter" | "invalid-yaml"; message: string }
	| { rule: "invalid-field"; message: string; path: string[]; unknown: boolean };
/** A file parsed: the checked value, the unchecked mapping, the body and every problem found. */
export type ParsedDocument<Value> = {
	/** Null when anything breaks the format. */
	value: Value | null;
	/** The unchecked mapping; null when none could be read. */
	raw: Record<string, unknown> | null;
	/** Null when `raw` is null. */
	body: string | null;
	problems: FormatProblem[];
};
/** The item keys a broken component's raw frontmatter lists, per relation; null where they are not known. */
export type KnownLists = { enqueues: string[] | null; dequeues: string[] | null; installs: string[] | null };
/** One component parsed: its node, and for a broken node the lists it still names, with its issues. */
export type ParsedComponent = {
	node: ComponentNode | BrokenNode;
	/** Null unless the node is broken. */
	knownLists: KnownLists | null;
	issues: Issue[];
};
