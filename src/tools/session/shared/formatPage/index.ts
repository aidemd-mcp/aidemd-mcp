import type { PagePart } from "@/tools/session/shared/types/index.js";

/** The page part of a reply (brief commitment 39): `page: <link>` or `page: not running`. */
export default function formatPage({ page }: { page: PagePart }): string {
	return page.running ? `page: ${page.link}` : "page: not running";
}
