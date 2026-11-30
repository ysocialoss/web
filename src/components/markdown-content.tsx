import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { MdBlock, MdNode } from "@/lib/markdown";

export type MarkdownLeaf = (text: string, plain: boolean) => ReactNode[];

export function renderMarkdown(blocks: MdBlock[], leaf: MarkdownLeaf): ReactNode[] {
  let keys = 0;
  const inline = (nodes: MdNode[]): ReactNode[] =>
    nodes.flatMap((node): ReactNode[] => {
      const key = `n${keys++}`;
      switch (node.type) {
        case "text":
          return leaf(node.text, false);
        case "code":
          return [
            <code
              key={key}
              className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.88em] break-words whitespace-pre-wrap"
            >
              {leaf(node.text, true)}
            </code>,
          ];
        case "strong":
          return [
            <strong key={key} className="font-semibold">
              {inline(node.children)}
            </strong>,
          ];
        case "em":
          return [<em key={key}>{inline(node.children)}</em>];
        case "del":
          return [
            <del key={key} className="text-muted-foreground decoration-1">
              {inline(node.children)}
            </del>,
          ];
        case "spoiler":
          return [<Spoiler key={key}>{inline(node.children)}</Spoiler>];
      }
    });
  const blocksOut = (list: MdBlock[]): ReactNode[] =>
    list.flatMap((block): ReactNode[] => {
      const key = `b${keys++}`;
      switch (block.type) {
        case "inline":
          return inline(block.nodes);
        case "fence":
          return [
            <span
              key={key}
              data-slot="markdown-fence"
              className="my-1.5 block overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-[0.85em] leading-snug whitespace-pre"
            >
              {leaf(block.text, true)}
            </span>,
          ];
        case "quote":
          return [
            <span
              key={key}
              data-slot="markdown-quote"
              className="my-1 block border-l-2 border-mention/50 pl-3 text-foreground/80"
            >
              {blocksOut(block.blocks)}
            </span>,
          ];
        case "heading":
          return [
            <span
              key={key}
              className={cn(
                "block font-semibold leading-snug",
                block.level === 1 && "text-[1.35em]",
                block.level === 2 && "text-[1.18em]",
                block.level === 3 && "text-[1.06em]",
              )}
            >
              {inline(block.nodes)}
            </span>,
          ];
        case "list":
          return [
            <span key={key} className="my-0.5 block">
              {block.items.map((item, position) => (
                <span key={position} className="relative block pl-6">
                  <span
                    aria-hidden="true"
                    className="absolute left-1 text-muted-foreground tabular-nums"
                  >
                    {block.ordered ? `${block.start + position}.` : "\u2022"}
                  </span>
                  {inline(item)}
                </span>
              ))}
            </span>,
          ];
      }
    });
  return blocksOut(blocks);
}

function Spoiler({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={shown ? undefined : "Hidden text, activate to reveal"}
      data-revealed={shown || undefined}
      data-track="spoiler"
      onClick={(event) => {
        if (shown) return;
        event.stopPropagation();
        setShown(true);
      }}
      onKeyDown={(event) => {
        if (!shown && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          setShown(true);
        }
      }}
      className={cn(
        "rounded-sm px-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        shown
          ? "bg-muted"
          : "cursor-pointer bg-muted-foreground/35 text-transparent select-none [&_*]:text-transparent",
      )}
    >
      {children}
    </span>
  );
}
