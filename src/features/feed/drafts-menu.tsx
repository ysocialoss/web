import { useState } from "react";
import { Disc3, Hourglass, NotepadText, Search, Trash2, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { gifMediaUrl, postImageUrl, songCoverUrl, type PostDraft } from "@/lib/api";
import { timeAgo } from "@/lib/time-ago";
import { draftDaysLeft, draftExpiresSoon } from "./post-drafts";

function ExpiryNotice({ draft }: { draft: PostDraft }) {
  if (!draftExpiresSoon(draft)) return null;
  const days = draftDaysLeft(draft);
  const when = days === 0 ? "today" : days === 1 ? "in 1 day" : `in ${days} days`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 focus-visible:outline-2 focus-visible:outline-ring dark:text-amber-400"
          />
        }
      >
        <Hourglass className="size-3" aria-hidden="true" />
        Expires {when}
      </TooltipTrigger>
      <TooltipContent>
        This draft expires {when}. Saving it again keeps it for another year.
      </TooltipContent>
    </Tooltip>
  );
}

function DraftAttachments({ draft }: { draft: PostDraft }) {
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const images = draft.imageIds.filter((id) => !broken.has(id));
  if (!images.length && !draft.gif && !draft.song && !draft.poll) return null;
  return (
    <div className="mt-3 space-y-2">
      {images.length > 0 && (
        <ul
          aria-label={`${images.length} attached ${images.length === 1 ? "image" : "images"}`}
          className="flex flex-wrap gap-2"
        >
          {images.map((id) => (
            <li key={id} className="size-24 overflow-hidden rounded-lg bg-muted">
              <img
                src={postImageUrl(id)}
                alt=""
                loading="lazy"
                decoding="async"
                onError={() => setBroken((current) => new Set(current).add(id))}
                className="size-full object-cover"
              />
            </li>
          ))}
        </ul>
      )}
      {draft.gif && (
        <div className="relative w-fit max-w-full overflow-hidden rounded-lg bg-muted">
          <img
            src={gifMediaUrl(draft.gif.previewUrl)}
            alt={draft.gif.title || "Attached GIF"}
            loading="lazy"
            className="max-h-40 max-w-full object-contain"
          />
          <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            GIF
          </span>
        </div>
      )}
      {draft.song && (
        <p className="flex items-center gap-2 rounded-lg border bg-background/60 p-2 text-sm">
          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
            {draft.song.coverMd5 ? (
              <img
                src={songCoverUrl(draft.song.coverMd5, 56) ?? undefined}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            ) : (
              <Disc3 className="size-4" aria-hidden="true" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium">{draft.song.title}</span>
            <span className="block truncate text-xs text-muted-foreground">{draft.song.artist}</span>
          </span>
        </p>
      )}
      {draft.poll && (
        <div className="rounded-lg border bg-background/60 p-3">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Vote className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 break-words">{draft.poll.title}</span>
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {draft.poll.options.map((option, index) => (
              <li key={index} className="rounded-full bg-muted px-2.5 py-1 text-xs break-words">
                {option}
              </li>
            ))}
          </ul>
          {draft.poll.anonymous && (
            <p className="mt-2 text-xs text-muted-foreground">Anonymous poll</p>
          )}
        </div>
      )}
    </div>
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
  const [query, setQuery] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  if (!drafts.length) return null;
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? drafts.filter(
        (draft) =>
          draft.content.toLowerCase().includes(needle) ||
          draft.poll?.title.toLowerCase().includes(needle),
      )
    : drafts;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
          setConfirming(null);
        }
      }}
    >
      <DialogTrigger
        render={
          <IconButton
            label="Drafts"
            type="button"
            disabled={disabled}
            className="rounded-full text-muted-foreground"
          />
        }
      >
        <NotepadText aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className="sm:h-[calc(100dvh-4rem)] sm:max-h-[56rem] sm:max-w-3xl sm:grid-rows-[auto_auto_minmax(0,1fr)] max-sm:min-h-[75dvh]">
        <DialogHeader className="pr-10">
          <DialogTitle className="text-lg">Drafts</DialogTitle>
        </DialogHeader>
        {drafts.length > 4 ? (
          <label className="relative block">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search drafts"
              aria-label="Search drafts"
              className="pl-9"
            />
          </label>
        ) : (
          <span className="hidden sm:block" />
        )}
        <ul className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1">
          {shown.length === 0 && (
            <li className="py-8 text-center text-sm text-muted-foreground">
              No drafts match your search.
            </li>
          )}
          {shown.map((draft) => (
            <li key={draft.id} className="rounded-xl border bg-card p-4 text-card-foreground">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>Edited {timeAgo(draft.updatedAt)}</span>
                <ExpiryNotice draft={draft} />
              </div>
              <button
                type="button"
                className="mt-2 block w-full cursor-pointer rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => {
                  setOpen(false);
                  onPick(draft);
                }}
              >
                <p className="line-clamp-6 text-sm break-words whitespace-pre-wrap">
                  {draft.content.trim() || (
                    <span className="text-muted-foreground">No text, attachments only</span>
                  )}
                </p>
                <DraftAttachments draft={draft} />
              </button>
              <div className="mt-4 flex items-center justify-end gap-2">
                {confirming === draft.id ? (
                  <>
                    <span className="mr-auto text-sm">Delete this draft?</span>
                    <span className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                        Keep
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setConfirming(null);
                          onDelete(draft);
                        }}
                      >
                        <Trash2 aria-hidden="true" /> Delete
                      </Button>
                    </span>
                  </>
                ) : (
                  <IconButton
                    label="Delete draft"
                    type="button"
                    size="icon-sm"
                    className="rounded-full text-muted-foreground"
                    onClick={() => setConfirming(draft.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </IconButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
