import * as z from "zod";

/**
 * The closed list of rules a fault can name, the one place it lives. Each rule comes from
 * `.aide/docs/component-graph.md` § Rules every agent checks or from the system documentation format;
 * the order is the order the reader reports them in.
 */
const faultRuleSchema = z.enum([
	"unreadable",
	"no-frontmatter",
	"frontmatter-syntax",
	"invalid-field",
	"component-body",
	"missing-strategy",
	"extra-section",
	"misplaced-file",
	"invalid-folder-name",
	"missing-parent",
	"unresolved-consume",
]);

export default faultRuleSchema;
