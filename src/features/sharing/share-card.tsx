import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./share-card.css";
import { gifMediaUrl, postImageUrl, songCoverUrl, type Post } from "@/lib/api";
import {
  cardAvatarUrl, echoLine, formatDuration, formatShareCount, normalizeWave, pollShares, songProgress, textSize, textSizes,
  type ShareFormatId, type ShareStyleId,
} from "./share-card-styles";

type Cssvars = CSSProperties & Record<`--${string}`, string>;

const overflowing = (card: HTMLElement) => [".sc-frame", ".sc-post"].some((part) => {
  const node = card.querySelector<HTMLElement>(part);
  return !!node && node.scrollHeight > node.clientHeight + 1;
});

export function fitCard(card: HTMLElement, size: string) {
  card.dataset.size = size;
  delete card.dataset.compact;
  card.style.removeProperty("--sc-lines");
  if (!card.querySelector(".sc-frame")) return markClamped(card);
  if (overflowing(card)) card.dataset.compact = "";
  let level = textSizes.indexOf(size as (typeof textSizes)[number]);
  while (overflowing(card) && level < textSizes.length - 1) card.dataset.size = textSizes[++level]!;
  let lines = parseInt(getComputedStyle(card).getPropertyValue("--sc-lines"), 10);
  while (overflowing(card) && lines > 2) card.style.setProperty("--sc-lines", String(--lines));
  markClamped(card);
}

export function markClamped(card: HTMLElement) {
  for (const text of card.querySelectorAll<HTMLElement>(".sc-text, .sc-quote p")) {
    const slack = parseFloat(getComputedStyle(text).lineHeight) / 2 || 1;
    text.toggleAttribute("data-clamped", text.scrollHeight > text.clientHeight + slack);
  }
}

function rich(text: string): ReactNode[] {
  return text.split(/([#@]\w+)/u).map((part, index) =>
    index % 2 ? <span key={index} className="sc-tag">{part}</span> : part);
}

function Attachment({ post }: { post: Post }) {
  const { gif, song, voice, poll, quote, voiceChat } = post;
  if (post.imageIds.length) {
    const meta = post.images.find(({ id }) => id === post.imageIds[0]);
    const ratio = meta?.width && meta.height ? `${meta.width} / ${meta.height}` : "4 / 3";
    const ids = post.imageIds.slice(0, 4);
    return (
      <div className="sc-media" data-count={ids.length} style={{ "--sc-ratio": ratio } as Cssvars}>
        {ids.map((id) => <img key={id} src={postImageUrl(id)} alt="" />)}
      </div>
    );
  }
  if (gif) return <div className="sc-media sc-gif" data-count="1" style={{ "--sc-ratio": "1" } as Cssvars}><img src={gifMediaUrl(gif.url)} alt="" /></div>;
  if (song) {
    const cover = songCoverUrl(song.coverMd5, 250);
    return (
      <div className="sc-song">
        <div className="sc-disc">{cover && <img src={cover} alt="" />}</div>
        <div className="sc-track"><span className="sc-track-title">{song.title}</span><span className="sc-track-artist">{song.artist}</span></div>
        <div className="sc-progress"><span>{formatDuration(song.duration * songProgress)}</span><span className="sc-bar"><i style={{ "--sc-at": `${songProgress * 100}%` } as Cssvars} /></span><span>{formatDuration(song.duration)}</span></div>
      </div>
    );
  }
  if (poll) {
    const shares = pollShares(poll.options);
    const top = Math.max(...poll.options.map(({ votes }) => votes));
    const total = poll.options.reduce((sum, { votes }) => sum + votes, 0);
    return (
      <div className="sc-poll">
        {poll.options.map((option, index) => (
          <div key={index} className="sc-option" style={{ "--sc-share": `${shares[index]}%` } as Cssvars} data-top={option.votes === top ? "" : undefined}>
            <span>{option.label}</span><span>{shares[index]}%</span>
          </div>
        ))}
        <span className="sc-poll-total">{total} {total === 1 ? "vote" : "votes"}</span>
      </div>
    );
  }
  if (voice) {
    return (
      <div className="sc-voice">
        <span className="sc-play" />
        <span className="sc-wave">{normalizeWave(voice.waveform ?? []).map((height, index) => <i key={index} style={{ "--h": `${height}%` } as Cssvars} />)}</span>
        <time>{formatDuration(voice.durationMs / 1000)}</time>
      </div>
    );
  }
  if (quote?.state === "available") {
    const { author, content } = quote.post;
    return (
      <div className="sc-quote">
        <div className="sc-author"><AuthorAvatar key={author.id} url={cardAvatarUrl(author)} name={author.displayName.trim() || author.handle} /><span className="sc-who"><span className="sc-name">{author.displayName.trim() || author.handle}</span><span className="sc-handle">@{author.handle}</span></span></div>
        <p>{content}</p>
      </div>
    );
  }
  if (voiceChat) {
    return (
      <div className="sc-live">
        <span className="sc-live-state">{voiceChat.endedAt ? "Voice chat" : "Live now"}</span>
        <span className="sc-live-people"><span>{voiceChat.participantCount} {voiceChat.participantCount === 1 ? "person" : "people"}</span></span>
      </div>
    );
  }
  return null;
}

function kindOf(post: Post) {
  if (post.imageIds.length || post.gif) return "media";
  if (post.song) return "song";
  if (post.poll) return "poll";
  if (post.voice) return "voice";
  if (post.quote?.state === "available") return "quote";
  if (post.voiceChat) return "live";
  return "text";
}

function AuthorAvatar({ url, name }: { url: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <span className="sc-avatar sc-initials">{name.slice(0, 1)}</span>;
  return <img className="sc-avatar" src={url} alt="" onError={() => setFailed(true)} />;
}

function metaShown(card: HTMLElement) {
  const meta = card.querySelector<HTMLElement>(".sc-meta");
  return !!meta && getComputedStyle(meta).display !== "none";
}

export function ShareCard({ post, style, palette, format, stats, onStatsAvailable, ref }: {
  post: Post;
  style: ShareStyleId;
  palette: string;
  format: ShareFormatId;
  stats: boolean;
  onStatsAvailable?: (available: boolean) => void;
  ref?: React.Ref<HTMLElement>;
}) {
  const own = useRef<HTMLElement | null>(null);
  const kind = kindOf(post);
  const size = textSize(post.content.length, kind !== "text");
  useLayoutEffect(() => {
    const card = own.current;
    if (!card) return;
    const fit = () => {
      delete card.dataset.plain;
      fitCard(card, size);
      onStatsAvailable?.(metaShown(card));
      if (stats) return;
      card.dataset.plain = "";
      fitCard(card, size);
    };
    fit();
    const images = [...card.querySelectorAll("img")].filter((image) => !image.complete);
    images.forEach((image) => image.addEventListener("load", fit, { once: true }));
    return () => images.forEach((image) => image.removeEventListener("load", fit));
  }, [post, style, palette, format, stats, size, onStatsAvailable]);
  const date = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(new Date(post.createdAt));
  const name = post.author.displayName.trim() || post.author.handle;
  const setRef = (node: HTMLElement | null) => {
    own.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };
  return (
    <article ref={setRef} className="sc" data-style={style} data-palette={palette} data-format={format} data-size={size} data-kind={kind} data-plain={stats ? undefined : ""}>
      <div className="sc-bg"><span className="sc-art" /></div>
      <div className="sc-echo" aria-hidden="true">{Array.from({ length: 7 }, (_, index) => <span key={index}>{echoLine(name)}</span>)}</div>
      <div className="sc-frame">
        <header className="sc-head">
          <span className="sc-wordmark" />
          <span className="sc-sticker"><span className="sc-sticker-cut" /><span className="sc-hat" /></span>
          <span className="sc-note"><span className="sc-hat" />Shared from ysocial</span>
        </header>
        <div className="sc-post">
          <div className="sc-author">
            <AuthorAvatar key={post.author.id} url={cardAvatarUrl(post.author)} name={name} />
            <span className="sc-who"><span className="sc-name">{name}</span><span className="sc-handle">@{post.author.handle}</span></span>
          </div>
          <div className="sc-body">
            {post.content && <p className="sc-text">{rich(post.content)}</p>}
            <Attachment post={post} />
          </div>
          <div className="sc-meta"><span>{date}</span><span><b>{formatShareCount(post.likes)}</b> likes</span><span><b>{formatShareCount(post.replies)}</b> replies</span></div>
        </div>
        <footer className="sc-foot"><span className="sc-wordmark" /><span className="sc-url">ysocial.cc/@{post.author.handle}</span></footer>
      </div>
    </article>
  );
}
