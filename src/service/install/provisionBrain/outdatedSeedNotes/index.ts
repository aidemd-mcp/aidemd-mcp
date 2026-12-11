import type { OutdatedSectionVersion, SeedSectionMarker } from "@/types/index.js";

/**
 * Every known outdated version of a seeded kanban note, recorded as the
 * fingerprint of its body (the seed text without its leading frontmatter block,
 * see `splitSeedFrontmatter` and `fingerprintSection`) and the free-text
 * `seenIn` label `outdatedTemplateSections` records for the same version. The
 * record holds fingerprints, never texts: `classifySeedNote` only has to answer
 * "is this note a known older version?".
 *
 * It is separate from `outdatedTemplateSections` because the two fingerprint
 * different text: a template section includes the seed's frontmatter, while the
 * note a brain holds has that frontmatter split into real note frontmatter, so
 * the note's text is the body.
 *
 * A note is outdated only when its body fingerprint is listed here and differs
 * from the current seed's. A note that matches nothing here is a customization
 * and is never offered for overwrite. Whenever a kanban seed's text changes,
 * append its previous body fingerprint to the matching marker below.
 */
const outdatedSeedNotes: Partial<Record<SeedSectionMarker, readonly OutdatedSectionVersion[]>> = {
	"kanban-index": [
		{
			fingerprint: "e42fcb2aed87d6b5186fd695cc98a420bf884ff4a05e1db523be0151025af0cb",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "b65c45c1fc2bb93fdeaea96211f1cdbc0419b2b44598fa5917c9c7c9aae3d772",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "21cf698aace8eac01b9240fa008d9292c909e018bf787a04db97a1e7909ae246",
			seenIn: "82cab85 through v0.13.0 (before the never-truncate slug rule)",
		},
		{
			fingerprint: "94ad2592710cfa09d33e6b2f98171db36db932bedb159185f9fbbfdd1990cec3",
			seenIn: "v0.21.1 and earlier (7ca7d03, before the sprint layout)",
		},
		{
			fingerprint: "b4b68f1ef14fb0fa423246f38c584b254a08664e60fd7436a9f7311c3ec11919",
			seenIn: "v0.23.0 (ad37132, sprints named after dates)",
		},
		{
			fingerprint: "8af135aa2920d1510c82646ffd0cf2335e9ff34968223f3e7ae24d4d4b950dea",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-create": [
		{
			fingerprint: "f076dfb6d78cfc1eed4c2ae0a9b2b13d9a6bd49f4576cf32b789a4726c195d08",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "c13d46e23f87517e97cceb9e4f8e543567ff76894302dfb9930ba999ea2de83f",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "8ec77c0859c74d17111e87632d4b2d5557f7057f8d18df4010b68f5b5b029720",
			seenIn: "v0.21.1 and earlier (7ca7d03, before the sprint layout)",
		},
		{
			fingerprint: "8aee4f9236598855a5f92635263db0b7c959f6663d0233f789155889b9f28ab9",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-work": [
		{
			fingerprint: "b8ccc7895bf02aaadfda201fdb7e3498232bd260a40bed6eb3ceda18a80e4557",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "adac40e39d66b2edce30acca0b215b39f9318f4f2e39e44b3f077d98c7247a60",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "673477ff9a08e09f6f61b9388f90a4c7e3bb580ec2359a30f1f406786e0079b3",
			seenIn: "v0.21.1 and earlier (7ca7d03, before the sprint layout)",
		},
		{
			fingerprint: "a1abcaf975abd5da1fde7dc4750dcf244b408ea30150cc26779e3d93cf849425",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-manage": [
		{
			fingerprint: "8e75beddfdd132b01cc0212725508b06825fa905d823015f4b44d8a8abeaab08",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "5552df275b6ccfac89c113b81bb06698cfda07303f4cfa0c62a263c95145d0f6",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "62203fb3486b47d00dff1c690f2fa56ed65bfef7e9aa1abf873249e9aa0c5dca",
			seenIn: "v0.21.1 and earlier (7ca7d03, before the sprint layout)",
		},
		{
			fingerprint: "37a9806b2a10f580169bd2bb2845e394085050b7733b41535bd6ff9f2eda36a9",
			seenIn: "v0.23.0 (ad37132, sprints named after dates)",
		},
		{
			fingerprint: "a6dc77ac97b32fac246cd9ed2b15768d9725f10a57e9cb08379ca216835aa3e4",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-move": [
		{
			fingerprint: "93f5a9d159fef791765c4fa640132e03109a53914a69765902e665755dfc3e25",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "04d6c42fee38cdcf61a5710f3bbce6caf826641395920a35874a637dadf7beb3",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "0a9079a52a8192001be66a7c919905e9ae2b89acd3766e4ee5755bc2711909c2",
			seenIn: "v0.21.1 and earlier (7ca7d03, before the sprint layout)",
		},
		{
			fingerprint: "54036b5094c65e9950ee70d163e2400c2428a591ecf95c9105537edb24938663",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-complete": [
		{
			fingerprint: "b9f26628f08f249bdcadc9ca1186f6ed61de7dd39758c6bd6f7153cfd0b9cb3c",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "58ab1d4de08e13ce1944ba9f774e4f7caf17d0f7567ff3d00ff7b0e45644e141",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "d463395f9ec242de95dd4c4492fe24dd187f6116f895a67d6aab9ee450a15bac",
			seenIn: "v0.21.1 and earlier (7ca7d03, before the sprint layout)",
		},
		{
			fingerprint: "b518cbb208f312cb632cc5ec1d817976c3283fda66005b1ebbf980b97e40599f",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-stash": [
		{
			fingerprint: "5bcc11d0efbe2622b7bb891468ee79e372edeb147253ef19c1a01f7ce5680bd2",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "15adac57b9031913f01cac80935ed55961d7127180078c8b89baf3f0489f475e",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "a72caebfd7cd78a3c5a2f59fa673eebdedf3453458b46a9d36bdda3ffd1fc59b",
			seenIn: "v0.21.1 and earlier (7ca7d03, before the sprint layout)",
		},
		{
			fingerprint: "2bc986e9c842c2a52e0bdc41dac333cccae30eeb6f750331a99614e5dc1a62ff",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-review": [
		{
			fingerprint: "e2be6adbd300fbc7c54082563223185a409523e868fe68591750cc375b210f8d",
			seenIn: "unreleased 0831d94–bbc3c40",
		},
		{
			fingerprint: "875d6f24a9101d7ac2f255a4e6dde04b6ab661db56f0f2720540010ce7a964a2",
			seenIn: "unreleased 24826d4 (\"card\" wording)",
		},
		{
			fingerprint: "e432680295c12f6be6f45684f8895ee6930ed05730f72538644968633710ae87",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-plan-sprint": [
		{
			fingerprint: "817bbe9c1b2428c9cc5b149f5d6bd9d437cd2d3c6b3d9388147d46896ad7413e",
			seenIn: "v0.23.0 (ad37132, sprints named after dates)",
		},
		{
			fingerprint: "ee1ad839aa6c232cdcfc19d39601da311f383bcec0fd5661bd5250c0be335906",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-start-sprint": [
		{
			fingerprint: "e34a43b1718cc09c15aeb21a681cdb3a7b5fcaa983b220f5235a0596109b26f1",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-close-sprint": [
		{
			fingerprint: "4a41f1d419328c4ad8b503566f4eddd94b5372be504439e8f22ed4748df49ee7",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
	"kanban-epic": [
		{
			fingerprint: "0e4dc598f8834834e776d1ec435138954c0f060acadccb5eca01754bd393c5de",
			seenIn: "v0.27.0 and earlier (folder board layout, before brain-md-contract 0.2.0)",
		},
	],
};

export default outdatedSeedNotes;
