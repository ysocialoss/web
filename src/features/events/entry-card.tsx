import { Heart, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { BlurhashImage } from "@/components/blurhash-image";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { eventImageUrl, type EventField, type EventImage, type GalleryItem } from "./events-api";
import MarkdownView from "./markdown-view";

type Data = GalleryItem["data"];

function split(fields: EventField[], data: Data, images: EventImage[]) {
  const pictures = fields
    .filter((field) => field.type === "image")
    .flatMap((field) => {
      const image = images.find((item) => item.id === data[field.key]);
      return image ? [{ field, image }] : [];
    });
  const heading = fields.find((field) => field.type === "text" && typeof data[field.key] === "string" && data[field.key] !== "");
  const rest = fields.filter((field) => {
    if (field.type === "image" || field === heading) return false;
    const value = data[field.key];
    return !(value === undefined || value === "" || (field.type === "checkbox" && value !== true));
  });
  return { pictures, heading, rest };
}

export function EntryContent({
  slug,
  fields,
  data,
  images,
  children,
}: {
  slug: string;
  fields: EventField[];
  data: Data;
  images: EventImage[];
  children?: ReactNode;
}) {
  const { pictures, heading, rest } = split(fields, data, images);
  return (
    <>
      {pictures.map(({ field, image }) => (
        <BlurhashImage
          key={field.key}
          src={eventImageUrl(slug, image.id)}
          alt={field.label}
          width={image.width}
          height={image.height}
          blurhash={image.blurhash}
          maxHeight={420}
          className="w-full! rounded-none"
        />
      ))}
      <div className="flex flex-col gap-4 p-5">
        {heading && <h3 className="font-heading text-xl leading-snug font-semibold text-balance">{String(data[heading.key])}</h3>}
        {children}
        {rest.map((field) => {
          const value = data[field.key];
          return (
            <div key={field.key} className="flex flex-col gap-1">
              <p className="text-sm font-semibold">{field.label}</p>
              {field.type === "longtext" ? (
                <MarkdownView source={String(value)} />
              ) : field.type === "url" ? (
                <a href={String(value)} target="_blank" rel="noopener noreferrer" className="text-sm break-all text-primary underline underline-offset-2">
                  {String(value)}
                </a>
              ) : (
                <p className="text-sm break-words text-foreground/85">{value === true ? "Yes" : String(value)}</p>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

export function EntryCard({
  slug,
  fields,
  item,
  place,
  note,
  voteAction,
}: {
  slug: string;
  fields: EventField[];
  item: GalleryItem;
  place?: number;
  note?: string | null;
  voteAction?: { enabled: boolean; busy: boolean; label: string; onToggle: () => void };
}) {
  const author = item.author;
  return (
    <article
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-3xl bg-foreground/[0.05]",
        place === 1 && "bg-foreground/[0.09]",
      )}
    >
      <EntryContent slug={slug} fields={fields} data={item.data} images={item.images}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {place !== undefined && (
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-sm font-semibold tabular-nums",
                  place === 1 && "bg-amber-400 text-amber-950",
                )}
              >
                {place === 1 ? <Trophy className="size-4" aria-label="First place" /> : place}
              </span>
            )}
            {author ? (
              <>
                <Avatar size="sm">
                  {author.avatarUrl && <AvatarImage src={author.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                  <AvatarFallback>{(author.displayName || author.handle).slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="truncate text-sm font-medium">{author.displayName || author.handle}</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">Anonymous entry</span>
            )}
          </div>
          {item.votes !== null && (
            <span className="flex items-center gap-1.5 text-sm font-medium tabular-nums" aria-label={`${item.votes} votes`}>
              <Heart className="size-4 text-rose-500" aria-hidden="true" />
              {item.votes}
            </span>
          )}
        </div>
        {note && <p className="rounded-2xl bg-foreground/[0.07] px-4 py-3 text-sm font-medium">{note}</p>}
        {voteAction && (
          <Button
            type="button"
            variant={item.voted ? "secondary" : "default"}
            size="lg"
            className="mt-1 rounded-full"
            disabled={!voteAction.enabled || voteAction.busy}
            aria-pressed={item.voted}
            onClick={voteAction.onToggle}
          >
            <Heart className={cn(item.voted && "fill-current")} aria-hidden="true" />
            {voteAction.label}
          </Button>
        )}
      </EntryContent>
    </article>
  );
}
