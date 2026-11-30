import { useState } from "react";
import { Hourglass, Paperclip, NotepadText, Trash2 } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { PostDraft } from "@/lib/api";
import { timeAgo } from "@/lib/time-ago";
import { draftDaysLeft, draftExpiresSoon } from "./post-drafts";

function attachments(draft: PostDraft) {
  const parts: string[] = [];
  if (draft.imageIds.length)
    parts.push(draft.imageIds.length === 1 ? "1 image" : `${draft.imageIds.length} images`);
  if (draft.gif) parts.push("GIF");
  if (draft.poll) parts.push("Poll");
  return parts;
}

function ExpiryNotice({ draft }: { draft: PostDraft }) {
  if (!draftExpiresSoon(draft)) return null;
  const days = draftDaysLeft(draft);
  const when = days === 0 ? "today" : days === 1 ? "in 1 day" : `in ${days} days`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            role="img"
            tabIndex={0}
            aria-label={`This draft expires ${when}`}
            className="inline-flex text-amber-600 focus-visible:outline-2 focus-visible:outline-ring dark:text-amber-400"
          />
        }
      >
        <Hourglass className="size-3.5" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>
        This draft expires {when}. Saving it again keeps it for another year.
      </TooltipContent>
    </Tooltip>
  );
}

export function DraftsMenu({
  drafts,
  disabled,
  onPick,
  onDelete,
}: {
  drafts: PostDraft[];
  disabled?: boolean;
  onPick: (draft: PostDraft) => void;
  onDelete: (draft: PostDraft) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!drafts.length) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <IconButton
            label={`Drafts (${drafts.length})`}
            type="button"
            disabled={disabled}
            className="rounded-full text-muted-foreground"
          />
        }
      >
        <NotepadText aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <PopoverHeader className="px-4 pt-3 pb-1">
          <PopoverTitle>Drafts</PopoverTitle>
        </PopoverHeader>
        <ul className="max-h-80 overflow-y-auto overscroll-contain p-1.5">
          {drafts.map((draft) => {
            const extras = attachments(draft);
            return (
              <li key={draft.id} className="flex items-start gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onPick(draft);
                  }}
                  className="min-w-0 flex-1 rounded-xl px-3 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <span className="line-clamp-2 text-sm break-words">
                    {draft.content.trim() || "Attachments only"}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    {extras.length > 0 && <Paperclip className="size-3.5" aria-hidden="true" />}
                    {extras.length > 0 && <span>{extras.join(", ")}</span>}
                    {extras.length > 0 && <span aria-hidden="true">·</span>}
                    <span>{timeAgo(draft.updatedAt)}</span>
                  </span>
                </button>
                <span className="flex h-9 shrink-0 items-center">
                  <ExpiryNotice draft={draft} />
                </span>
                <IconButton
                  label="Delete draft"
                  type="button"
                  size="icon-sm"
                  className="mt-1 shrink-0 rounded-full text-muted-foreground"
                  onClick={() => onDelete(draft)}
                >
                  <Trash2 aria-hidden="true" />
                </IconButton>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
