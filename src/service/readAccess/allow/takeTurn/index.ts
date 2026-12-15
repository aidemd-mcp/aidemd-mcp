let tail: Promise<unknown> = Promise.resolve();

/**
 * Runs `work` after every earlier call has settled, so allows happen one at a time. Concurrent tool
 * calls (boot allows several folders at once) must not each pass the nesting check before either
 * keeps its entry. Returns the work's own result or rejection; a rejected work does not block the next.
 */
export default function takeTurn<T>(work: () => Promise<T>): Promise<T> {
	const result = tail.then(work);
	tail = result.catch(() => undefined);
	return result;
}
