/*
 * Splits a stored explanation (plain text with line breaks) into blocks the
 * panel can render: short section headers, paragraphs and bullet lists.
 * Older single-paragraph explanations become one paragraph.
 */

export type ExplanationBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: string[] };

/** A header is a short standalone line that ends with "?" or ":". */
const MAX_HEADING_LENGTH = 40;
const BULLET = /^[•*-]\s+/;

function clean(line: string) {
  // Drop any Markdown emphasis or heading marks that reached storage.
  return line
    .replace(/^#{1,6}\s*/, "")
    .replace(/\*\*|__/g, "")
    .trim();
}

export function parseExplanation(text: string): ExplanationBlock[] {
  const blocks: ExplanationBlock[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (BULLET.test(line)) {
      const item = clean(line.replace(BULLET, ""));
      if (!item) continue;
      const last = blocks.at(-1);
      if (last?.kind === "list") last.items.push(item);
      else blocks.push({ kind: "list", items: [item] });
      continue;
    }
    const content = clean(line);
    if (!content) continue;
    const isHeading =
      content.length <= MAX_HEADING_LENGTH && /[?:]$/.test(content);
    blocks.push({ kind: isHeading ? "heading" : "paragraph", text: content });
  }
  return blocks;
}
