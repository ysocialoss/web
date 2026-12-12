import { memo, useState, type ReactNode } from "react";
import { Globe } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "@/components/ui/external-link";
import { renderMarkdown, type MarkdownLeaf } from "@/components/markdown-content";
import { OBJECT, parseMarkdown } from "@/lib/markdown";
import { messageLinks, type MessageEmbed } from "./message-links";
import { LinkCard, PostCard, ProfileCard } from "./embeds";
import { findMentions, MentionLink } from "@/features/feed/mention-text";

const visibleLink = "text-primary underline underline-offset-2 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring";

function MessageLink({ href, children, className }: { href: string; children: ReactNode; className: string }) {
  const url = new URL(href);
  return url.origin === globalThis.location?.origin
    ? <Link to={href} className={className}>{children}</Link>
    : <ExternalLink href={href} className={className}>{children}</ExternalLink>;
}

export const MessageBody = memo(function MessageBody({ text, mentions }: { text: string; mentions?: ReadonlyMap<string, { handle: string }> }) {
  const { parts, embeds } = messageLinks(text, import.meta.env.DEV, globalThis.location?.origin);
  const onlyCard =
    (embeds[0]?.kind === "post" || embeds[0]?.kind === "profile") &&
    parts.filter((part) => part.kind !== "text" || part.text.trim()).length === 1;
  const content = (() => {
    const links = parts.filter((part) => part.kind !== "text");
    const blocks = parseMarkdown(parts.map((part) => (part.kind === "text" ? part.text : OBJECT)).join(""));
    let used = 0;
    let keys = 0;
    const leaf: MarkdownLeaf = (value, plain) =>
      value.split(OBJECT).flatMap((piece, position) => {
        const out: ReactNode[] = [];
        const link = position > 0 ? links[used++] : undefined;
        if (link) {
          const url = new URL(link.href);
          out.push(plain || url.username || url.password
            ? link.text
            : <MessageLink key={`l${keys++}`} href={link.href} className={visibleLink}><bdi>{link.text}</bdi></MessageLink>);
        }
        if (piece && !plain && mentions?.size) {
          let end = 0;
          for (const match of findMentions(piece)) {
            const target = mentions.get(match.handle);
            if (!target) continue;
            if (match.start > end) out.push(piece.slice(end, match.start));
            out.push(<MentionLink key={`m${keys++}`} handle={target.handle}>{match.text}</MentionLink>);
            end = match.end;
          }
          if (end < piece.length) out.push(piece.slice(end));
        } else if (piece) out.push(piece);
        return out;
      });
    return renderMarkdown(blocks, leaf);
  })();
  return (
    <div className="min-w-0">
      {!onlyCard && <p dir="auto" className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">{content}</p>}
      {embeds.length > 0 && (
        <div className="mt-2 max-w-md space-y-2">
          {embeds.map((embed) => embed.kind === "post" ? <PostCard key={embed.href} postId={embed.link.postId} href={embed.href} />
            : embed.kind === "profile" ? <ProfileCard key={embed.href} handle={embed.handle} />
            : embed.kind === "website" ? <LinkCard key={embed.href} href={embed.href} />
            : <MediaEmbed key={embed.href} embed={embed} />)}
        </div>
      )}
    </div>
  );
});

function MediaEmbed({ embed }: { embed: MessageEmbed }) {
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);
  if (embed.kind !== "youtube" && embed.kind !== "image") return null;
  const label = embed.kind === "youtube" ? "Load video" : "Show image";
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card text-sm">
      <div className="flex min-w-0 items-center gap-2 px-3 py-2">
        <Globe aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <MessageLink href={embed.href} className="min-w-0 flex-1 truncate font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          <bdi>{embed.hostname}</bdi>
        </MessageLink>
        {!shown && <Button type="button" size="sm" variant="ghost" onClick={() => setShown(true)}>{label}</Button>}
      </div>
      {failed && <p role="status" className="px-3 pb-2 text-xs text-muted-foreground">Preview unavailable</p>}
      {shown && embed.kind === "image" && !failed && (
        <img alt="Shared image" src={embed.href} referrerPolicy="no-referrer" decoding="async" className="block max-h-80 w-full border-t object-contain" onError={() => setFailed(true)} />
      )}
      {shown && embed.kind === "youtube" && (
        <iframe title="YouTube video" src={`https://www.youtube-nocookie.com/embed/${embed.videoId}`}
          referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation"
          allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="aspect-video w-full border-t" />
      )}
    </div>
  );
}
