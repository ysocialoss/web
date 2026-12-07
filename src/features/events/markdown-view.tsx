import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

const linkSchemes = new Set(["http:", "https:", "mailto:"]);

function safeLink(url: string) {
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    return linkSchemes.has(new URL(url).protocol) ? url : "";
  } catch {
    return "";
  }
}

function safeImage(url: string) {
  return url.startsWith("/api/events/") && !url.includes("..") ? url : "";
}

const components: Components = {
  h1: ({ children }) => <h2 className="mt-6 mb-2 text-xl font-semibold tracking-tight first:mt-0">{children}</h2>,
  h2: ({ children }) => <h3 className="mt-5 mb-2 text-lg font-semibold tracking-tight first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mt-4 mb-1.5 text-base font-semibold first:mt-0">{children}</h4>,
  h4: ({ children }) => <h4 className="mt-4 mb-1.5 text-base font-semibold first:mt-0">{children}</h4>,
  h5: ({ children }) => <h5 className="mt-3 mb-1 text-sm font-semibold first:mt-0">{children}</h5>,
  h6: ({ children }) => <h6 className="mt-3 mb-1 text-sm font-semibold first:mt-0">{children}</h6>,
  p: ({ children }) => <p className="my-3 leading-relaxed first:mt-0 last:mb-0">{children}</p>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
      {children}
    </a>
  ),
  ul: ({ children, className }) => (
    <ul className={cn("my-3 list-disc space-y-1 pl-6", className?.includes("contains-task-list") && "list-none pl-1")}>
      {children}
    </ul>
  ),
  ol: ({ children }) => <ol className="my-3 list-decimal space-y-1 pl-6">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 pl-4 text-muted-foreground">{children}</blockquote>
  ),
  hr: () => <hr className="my-5" />,
  img: ({ src, alt }) =>
    src ? <img src={src} alt={alt ?? ""} loading="lazy" className="my-3 max-h-120 max-w-full rounded-xl" /> : null,
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-[0.85em] leading-snug">
      {children}
    </pre>
  ),
  code: ({ children, className }) => (
    <code className={cn(!className && "rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.88em]", className)}>
      {children}
    </code>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b px-3 py-1.5 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b px-3 py-1.5">{children}</td>,
  input: ({ checked }) => <input type="checkbox" checked={checked} disabled readOnly className="mr-2 align-middle" />,
};

export default function MarkdownView({ source, className }: { source: string; className?: string }) {
  if (!source.trim()) return <p className="text-sm text-muted-foreground">Nothing to show yet.</p>;
  return (
    <div className={cn("text-sm break-words", className)}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={(url, key) => (key === "src" ? safeImage(url) : safeLink(url))}
        components={components}
      >
        {source}
      </Markdown>
    </div>
  );
}
