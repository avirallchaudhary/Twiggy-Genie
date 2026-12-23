export type InlineSegment =
  | { type: "text"; text: string }
  | { type: "bold"; text: string };

export type MarkdownBlock =
  | { type: "paragraph"; segments: InlineSegment[] }
  | { type: "ul"; items: InlineSegment[][] }
  | { type: "ol"; items: InlineSegment[][] };

export function parseInlineMarkdown(line: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const regex = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", text: line.slice(lastIndex, match.index) });
    }
    segments.push({ type: "bold", text: match[1] });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    segments.push({ type: "text", text: line.slice(lastIndex) });
  }
  return segments.length > 0 ? segments : [{ type: "text", text: line }];
}

export function parseMarkdownBlocks(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let ulItems: InlineSegment[][] = [];
  let olItems: InlineSegment[][] = [];

  const flushLists = () => {
    if (ulItems.length > 0) {
      blocks.push({ type: "ul", items: ulItems });
      ulItems = [];
    }
    if (olItems.length > 0) {
      blocks.push({ type: "ol", items: olItems });
      olItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushLists();
      continue;
    }

    const ulMatch = /^[-*]\s+(.+)$/.exec(line);
    if (ulMatch) {
      if (olItems.length > 0) flushLists();
      ulItems.push(parseInlineMarkdown(ulMatch[1]));
      continue;
    }

    const olMatch = /^\d+\.\s+(.+)$/.exec(line);
    if (olMatch) {
      if (ulItems.length > 0) flushLists();
      olItems.push(parseInlineMarkdown(olMatch[1]));
      continue;
    }

    flushLists();
    blocks.push({ type: "paragraph", segments: parseInlineMarkdown(line) });
  }

  flushLists();
  return blocks;
}
