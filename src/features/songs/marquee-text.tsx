import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

const edge = "1.25rem";
const mask = `linear-gradient(to right, #000 calc(100% - ${edge}), transparent)`;
const sweep =
  "inline-block will-change-transform motion-safe:animate-[quote-rotate_var(--quote-duration)_ease-in-out_infinite_alternate]";

export function MarqueeText({ children, className }: { children: string; className?: string }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(0);
  useLayoutEffect(() => {
    const box = outer.current;
    const text = inner.current;
    if (!box || !text) return;
    const measure = () => setOverflow(Math.max(0, Math.ceil(text.offsetWidth - box.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(text);
    return () => observer.disconnect();
  }, [children]);
  const sliding = overflow > 0;
  const style = {
    "--quote-shift": `${-overflow}px`,
    "--quote-duration": `${Math.max(6, overflow / 14 + 4).toFixed(1)}s`,
  } as CSSProperties;
  return (
    <span
      ref={outer}
      title={sliding ? children : undefined}
      className={cn("block overflow-hidden whitespace-nowrap", className)}
      style={sliding ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
    >
      <span ref={inner} className={sliding ? sweep : "inline-block"} style={style}>
        {children}
      </span>
    </span>
  );
}
