import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Bold, Code, Heading, Italic, Link2, List, ListChecks, ListOrdered, Quote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  continueList,
  indentList,
  insertLink,
  prefixLines,
  toggleHeading,
  wrapSelection,
  type Selection,
} from "./markdown-edit";

const MarkdownView = lazy(() => import("./markdown-view"));

export function MarkdownEditor({
  id,
  value,
  onChange,
  maxLength,
  rows = 6,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  rows?: number;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [tab, setTab] = useState("write");
  const area = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(value);
  const pending = useRef<{ start: number; end: number } | null>(null);
  useLayoutEffect(() => {
    latest.current = value;
  });
  useLayoutEffect(() => {
    const target = pending.current;
    if (!target || !area.current) return;
    pending.current = null;
    area.current.setSelectionRange(target.start, target.end);
  });

  function current(): Selection {
    const element = area.current;
    const end = latest.current.length;
    return { text: latest.current, start: element?.selectionStart ?? end, end: element?.selectionEnd ?? end };
  }

  function apply(next: Selection) {
    if (next.text.length > maxLength) return;
    pending.current = { start: next.start, end: next.end };
    latest.current = next.text;
    onChange(next.text);
    area.current?.focus();
  }

  const bold = () => apply(wrapSelection(current(), "**", "**", "bold text"));
  const italic = () => apply(wrapSelection(current(), "_", "_", "italic text"));
  const code = () => apply(wrapSelection(current(), "`", "`", "code"));
  const link = () => apply(insertLink(current()));
  const heading = () => apply(toggleHeading(current()));
  const quote = () => apply(prefixLines(current(), () => "> ", /^> ?/));
  const bullets = () => apply(prefixLines(current(), () => "- ", /^[-*+] (\[[ xX]\] )?/));
  const numbers = () => apply(prefixLines(current(), (index) => `${index + 1}. `, /^\d+\. /));
  const tasks = () => apply(prefixLines(current(), () => "- [ ] ", /^- \[[ xX]\] /));

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && !event.shiftKey && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === "b") {
        event.preventDefault();
        bold();
        return;
      }
      if (key === "i") {
        event.preventDefault();
        italic();
        return;
      }
      if (key === "k") {
        event.preventDefault();
        link();
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey && !modifier && !event.altKey) {
      const next = continueList(current());
      if (next) {
        event.preventDefault();
        apply(next);
      }
      return;
    }
    if (event.key === "Tab" && !modifier && !event.altKey) {
      const next = indentList(current(), event.shiftKey);
      if (next) {
        event.preventDefault();
        apply(next);
      }
    }
  }

  const tools = [
    { label: "Heading", icon: Heading },
    { label: "Bold", icon: Bold },
    { label: "Italic", icon: Italic },
    { label: "Quote", icon: Quote },
    { label: "Code", icon: Code },
    { label: "Link", icon: Link2 },
    { label: "Bulleted list", icon: List },
    { label: "Numbered list", icon: ListOrdered },
    { label: "Task list", icon: ListChecks },
  ];

  function runTool(label: string) {
    if (label === "Heading") heading();
    else if (label === "Bold") bold();
    else if (label === "Italic") italic();
    else if (label === "Quote") quote();
    else if (label === "Code") code();
    else if (label === "Link") link();
    else if (label === "Bulleted list") bullets();
    else if (label === "Numbered list") numbers();
    else tasks();
  }

  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="write">Write</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        {tab === "write" && (
          <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center">
            {tools.map(({ label, icon: Icon }) => (
              <Button
                key={label}
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={label}
                title={label}
                onClick={() => runTool(label)}
              >
                <Icon />
              </Button>
            ))}
          </div>
        )}
      </div>
      <TabsContent value="write">
        <Textarea
          id={id}
          ref={area}
          rows={rows}
          value={value}
          maxLength={maxLength}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.currentTarget.value)}
          onKeyDown={onKeyDown}
        />
      </TabsContent>
      <TabsContent value="preview">
        <div className="min-h-24 rounded-lg border bg-background px-3 py-2">
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading preview...</p>}>
            <MarkdownView source={value} />
          </Suspense>
        </div>
      </TabsContent>
      <p className="text-right text-sm text-muted-foreground" aria-live="off">
        Markdown is supported. {value.length}/{maxLength}
      </p>
    </Tabs>
  );
}
