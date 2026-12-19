import type { ComponentConsume, Fault, GraphComponent } from "@/types/systemGraph/legacy/index.js";

const SURFACE_SEPARATOR = "/surface/";

/**
 * Resolve every consumes entry of every component against the surfaces the components provide.
 * Each entry of a component whose page parsed becomes one `ComponentConsume`, in the given order, so no
 * edge is dropped. A missing provider or a surface the provider does not provide is `unresolved` with one
 * `unresolved-consume` fault on the consumer's file; a provider whose own page is null is
 * `provider-invalid` with no fault, since its file already carries one. Pure: it reads nothing.
 */
export default function resolveConsumes({ components }: { components: GraphComponent[] }): {
	consumes: ComponentConsume[];
	faults: Fault[];
} {
	const byPath = new Map(components.map((component) => [component.path, component]));
	const consumes: ComponentConsume[] = [];
	const faults: Fault[] = [];

	for (const consumer of components) {
		if (!consumer.page) continue;
		for (const reference of consumer.page.consumes) {
			const split = reference.lastIndexOf(SURFACE_SEPARATOR);
			const provider = reference.slice(0, split);
			const surface = reference.slice(split + SURFACE_SEPARATOR.length);
			const edge = { consumer: consumer.path, reference, provider, surface };
			const target = byPath.get(provider);

			if (!target) {
				consumes.push({ ...edge, resolution: "unresolved" });
				faults.push({
					file: consumer.file,
					rule: "unresolved-consume",
					message: `${consumer.path} consumes ${reference}, but no component ${provider} exists.`,
					component: consumer.path,
					surface: reference,
				});
				continue;
			}
			if (!target.page) {
				consumes.push({ ...edge, resolution: "provider-invalid" });
				continue;
			}
			if (!target.page.provides.some((provided) => provided.name === surface)) {
				consumes.push({ ...edge, resolution: "unresolved" });
				faults.push({
					file: consumer.file,
					rule: "unresolved-consume",
					message: `${consumer.path} consumes ${reference}, but ${provider} provides no surface named ${surface}.`,
					component: consumer.path,
					surface: reference,
				});
				continue;
			}
			consumes.push({ ...edge, resolution: "resolved" });
		}
	}

	return { consumes, faults };
}
