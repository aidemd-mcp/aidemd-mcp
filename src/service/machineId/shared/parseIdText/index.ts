const ID_TEXT = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?:\r?\n)?$/;

/**
 * Returns the machine id when the text is exactly one UUID (8-4-4-4-12
 * hexadecimal digits, upper or lower case), optionally followed by one line
 * ending (`\n` or `\r\n`), and nothing else. The id comes back without the line
 * ending, in the case it was written. Any other text returns `null`.
 */
export default function parseIdText({ text }: { text: string }): string | null {
	const match = ID_TEXT.exec(text);
	return match ? match[1] : null;
}
