"use client";

import { parseMarkdownBlocks, type InlineSegment } from "@/lib/markdown";

function renderSegments(segments: InlineSegment[], keyPrefix: string) {
  return segments.map((seg, idx) =>
    seg.type === "bold" ? (
      <strong key={`${keyPrefix}-${idx}`} className="font-bold text-[#202020]">
        {seg.text}
      </strong>
    ) : (
      <span key={`${keyPrefix}-${idx}`}>{seg.text}</span>
    )
  );
}

export function MarkdownText({ content }: { content: string }) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-1.5 leading-relaxed">
      {blocks.map((block, bIdx) => {
        if (block.type === "ul") {
          return (
            <ul key={bIdx} className="list-disc space-y-1 pl-4">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderSegments(item, `${bIdx}-${iIdx}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={bIdx} className="list-decimal space-y-1 pl-4">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderSegments(item, `${bIdx}-${iIdx}`)}</li>
              ))}
            </ol>
          );
        }
        return <p key={bIdx}>{renderSegments(block.segments, `${bIdx}`)}</p>;
      })}
    </div>
  );
}
