import { SongCard } from "@/features/songs/song-card";
import { PublishedVoicePlayer } from "./voice-player";
import { PostImages } from "./post-images";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { timeAgo } from "@/lib/time-ago";
import { Bookmark, BookmarkOff, Check, Ellipsis, Info, Languages, LoaderCircle, Pencil, Pin, PinOff, Trash2, X } from "lucide-react";
import { ActionMenu } from "@/components/ui/action-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/icon-button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { DisplayName } from "@/components/display-name";
import { TwitchLive } from "@/features/profile/twitch-live";
import { ProfileHoverLink } from "@/features/profile/profile-hover-link";
import { MentionLink } from "./mention-text";
import { MentionTextarea } from "./mention-textarea";
import { PostActions } from "./post-actions";
import { currentVoiceChat, joinVoiceChat } from "@/lib/voice-chat";
import { PostText } from "./post-text";
import { languageName, usePostTranslation, useTranslationAvailable } from "@/lib/translation";
import { hasTooManyBlankLines, limitBlankLines } from "./post-content";
import { PostPoll } from "./post-poll";
import { PostVoiceChat } from "./post-voice-chat";
import { QuotedPostCard } from "./quoted-post";
import { RepostHeader } from "./repost-header";
import { AvatarCircles } from "@/components/ui/avatar-circles";
import { EditHistory } from "./edit-history";
import { cn } from "@/lib/utils";
import type { Post, RepostContext } from "@/lib/api";
import {
  JUMBO_MAX,
  emojiOnlyCount,
  loadEmojiIndex,
  peekEmojiIndex,
  renderShortcodes,
  toShortcodes,
} from "@/lib/emoji";
import { useEmojiIndex } from "@/lib/use-emoji-index";
import type { FeedState } from "./use-feed";
import { watchPost } from "./live-states";
import { ReportMenu, copyLinkAction } from "@/features/reports/report-menu";
import { useNow } from "@/hooks/use-now";
import { useOpenedOnce } from "@/hooks/use-opened-once";
import { useBlockedUser } from "@/features/reports/blocked-users";
import { linkDomain, observePost, surfaceForPath, trackFeedEvent, type TrackingContext } from "./tracking/tracker";
import { usePostTracking } from "./tracking/tracking-context";
import { explainedSurfaces, WhyThisPostDialog } from "./why-this-post";
import { gifMediaUrl } from "@/lib/api";

export function PostCard({
  post,
  feed,
  connectToNext = false,
  lineClassName,
  connectFromPrev = false,
  compact = false,
  focused = false,
  repost = null,
  replyContext = false,
  pinnedLabel = false,
  pinnable = false,
}: {
  post: Post;
  feed: FeedState;
  /** Draw the thread line below the avatar. "tight" stops at the card edge. */
  connectToNext?: boolean | "tight";
  lineClassName?: string;
  /** A thread line arrives from the post above; draw it down to the avatar. */
  connectFromPrev?: boolean;
  /** Tighter padding, used for nested replies. */
  compact?: boolean;
  /** The post a thread page is about: not clickable, slightly larger text. */
  focused?: boolean;
  /** Why this post is in the list: someone reposted it. */
  repost?: RepostContext | null;
  /** Say who a reply answers, for replies shown outside their thread. */
  replyContext?: boolean;
  pinnedLabel?: boolean;
  pinnable?: boolean;
}) {
  const navigate = useNavigate();
  const editorId = useId();
  const editorHelpId = useId();
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(post.content);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const deleteMounted = useOpenedOnce(confirmDelete);
  const explainMounted = useOpenedOnce(explaining);
  const mine = feed.canPost && post.author.id === feed.viewerId;
  const editable = useBefore(mine ? post.editExpiresAt : undefined);
  const translationAvailable = useTranslationAvailable();
  const translation = usePostTranslation(post.id, post.content);
  const translatable = translationAvailable && feed.canPost && Boolean(post.content) && !editing;
  const translateAction = {
    kind: "action" as const,
    icon: Languages,
    label: translation.shown ? "Show original" : translation.status === "loading" ? "Translating..." : "Translate",
    onClick: translation.toggle,
  };
  const articleRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = articleRef.current;
    return element ? watchPost(element, post.id, feed.viewerId) : undefined;
  }, [post.id, feed.viewerId]);
  const authorBlocked = useBlockedUser(post.author.id);
  const optimistic = feed.optimisticPostIds.includes(post.id);
  const tracking = usePostTracking();
  const tracked = tracking?.track !== false && !optimistic;
  const trackSurface = tracking?.surface;
  const explainSurface = trackSurface ?? surfaceForPath(window.location.pathname);
  const explainable = !focused && explainedSurfaces.has(explainSurface);
  const trackPosition = tracking?.position;
  const trackRequest = tracking?.requestId;
  const trackContext = useRef<TrackingContext | null>(null);
  useEffect(() => {
    trackContext.current = {
      surface: trackSurface ?? surfaceForPath(window.location.pathname),
      position: trackPosition,
      requestId: trackRequest,
    };
  });
  useEffect(() => {
    const element = articleRef.current;
    if (!element || !tracked) return;
    return observePost(element, post.id, () =>
      trackContext.current ?? { surface: surfaceForPath(window.location.pathname) });
  }, [post.id, tracked]);
  function trackClick(event: MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target)) return;
    const marked = target.closest<HTMLElement>("[data-track]");
    if (marked && event.currentTarget.contains(marked)) {
      const kind = marked.dataset.track;
      if (kind === "expand" && marked.getAttribute("aria-expanded") === "false") trackFeedEvent("expand", post.id);
      else if (kind === "spoiler" && marked.dataset.revealed === undefined) trackFeedEvent("spoiler", post.id);
      else if (kind === "media") trackFeedEvent("media_open", post.id);
      return;
    }
    const anchor = target.closest("a");
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute("href") ?? "";
    if (href === `/@${post.author.handle}`) trackFeedEvent("profile_open", post.id);
    else if (href === `/posts/${post.id}`) trackFeedEvent("open", post.id);
    else if (href.startsWith("/topics/"))
      trackFeedEvent("topic_open", post.id, { detail: decodeURIComponent(href.slice("/topics/".length)) });
    else if (/^https?:/i.test(href)) {
      const domain = linkDomain(href);
      if (domain) trackFeedEvent("link_open", post.id, { detail: domain });
    }
  }
  const busy = feed.pending.includes(post.id);
  const emojiIndex = useEmojiIndex(editing);
  const finalContent = emojiIndex
    ? renderShortcodes(content, emojiIndex)
    : content;
  const length = Array.from(finalContent.trim()).length;
  const hasAttachment = Boolean(post.gif || post.song || post.poll || post.voice || post.voiceChat || post.imageIds.length);
  const validCaption = (length > 0 || hasAttachment) && length <= 2000;
  const changed = finalContent.trim() !== post.content.trim();
  const jumbo = post.gif || post.song || post.voice || post.imageIds.length ? 0 : emojiOnlyCount(post.content);
  const openable = !focused && !optimistic && !editing;
  const openTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(openTimer.current), []);
  function openPost(event: MouseEvent<HTMLElement>) {
    window.clearTimeout(openTimer.current);
    if (!openable || event.defaultPrevented || event.button !== 0) return;
    const target = event.target as HTMLElement;
    // Portals (dialogs, tooltips) bubble through React but are not inside the card.
    if (!event.currentTarget.contains(target)) return;
    if (target.closest("a, button, input, textarea, label, [role='button'], [data-slot='tooltip-trigger']"))
      return;
    // Dragging to select ends in a click too; keep the selection.
    if (window.getSelection()?.toString()) return;
    if (post.voiceChat) {
      const live = post.voiceChat.endedAt === null;
      const session = currentVoiceChat();
      const inside = session.postId === post.id && session.status !== "idle";
      if (live && !inside && feed.canPost)
        void joinVoiceChat({ postId: post.id, title: post.content, hostId: post.voiceChat.hostId });
      return;
    }
    const path = `/posts/${post.id}`;
    if (event.metaKey || event.ctrlKey) {
      trackFeedEvent("open", post.id);
      window.open(path, "_blank");
      return;
    }
    // Double and triple clicks select a word or line. Wait briefly on the
    // text so the second click can cancel the navigation.
    if (event.detail > 1) return;
    const wait = target.closest("[data-selectable]") ? 220 : 0;
    openTimer.current = window.setTimeout(() => {
      if (window.getSelection()?.toString()) return;
      trackFeedEvent("open", post.id);
      void navigate(path);
    }, wait);
  }
  function closeEditor() {
    setContent(post.content);
    setEditing(false);
  }
  function save() {
    if (busy || !changed || !validCaption) return;
    if (feed.editPost(post, finalContent)) setEditing(false);
  }
  function startEditing() {
    const editableContent = hasTooManyBlankLines(post.content)
      ? limitBlankLines(post.content.replace(/\r\n/g, "\n")).value
      : post.content;
    const loaded = peekEmojiIndex();
    if (loaded || !/[^ -~\s]/.test(editableContent)) {
      setContent(loaded ? toShortcodes(editableContent, loaded) : editableContent);
      setEditing(true);
      return;
    }
    loadEmojiIndex()
      .then((index) => setContent(toShortcodes(editableContent, index)))
      .catch(() => setContent(editableContent))
      .finally(() => setEditing(true));
  }
  if (authorBlocked && !mine) return null;
  return (
    <article
      ref={articleRef}
      id={`post-${post.id}`}
      onClick={openPost}
      onClickCapture={trackClick}
      className={cn(
        "relative animate-in fade-in-0 duration-300",
        compact ? "py-3" : "py-5",
        openable && "cursor-pointer",
      )}
    >
      {connectFromPrev && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-0 left-4.25 w-0.5 bg-border",
            compact ? "h-3" : "h-5",
          )}
        />
      )}
      {connectToNext && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-4.25 w-0.5 rounded-t-full transition-colors",
            lineClassName ?? "bg-border",
            connectToNext === "tight"
              ? "bottom-0 top-12"
              : compact
                ? "-bottom-2 top-12"
                : "-bottom-4 top-15",
          )}
        />
      )}
      {repost && <RepostHeader repost={repost} viewerId={feed.viewerId} />}
      {!repost && pinnedLabel && post.pinned && (
        <p className="mb-1.5 ml-12 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Pin className="size-3.5 shrink-0" aria-hidden="true" />
          Pinned
        </p>
      )}
      <div className="flex items-start gap-3">
        <div className="relative size-9 shrink-0">
          <div
            role="status"
            aria-hidden={!optimistic}
            className={`pointer-events-none absolute inset-0 flex items-center justify-center text-muted-foreground transition-opacity duration-300 ease-in-out starting:opacity-0 motion-reduce:transition-none ${optimistic ? "opacity-100" : "opacity-0"}`}
          >
            <LoaderCircle
              className={`size-5 motion-reduce:animate-none ${optimistic ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="sr-only">{optimistic ? "Sending post…" : ""}</span>
          </div>
          <ProfileHoverLink
            handle={post.author.handle}
            aria-label={`View ${post.author.displayName}'s profile`}
            aria-hidden={optimistic || undefined}
            tabIndex={optimistic ? -1 : undefined}
            className={`absolute inset-0 rounded-[30%] [corner-shape:squircle] outline-none transition-opacity duration-300 ease-in-out starting:opacity-0 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${optimistic ? "pointer-events-none opacity-0" : "opacity-100"}`}
          >
            <Avatar userId={post.author.id} className="size-9">
              {post.author.avatarUrl && (
                <AvatarImage
                  src={post.author.avatarUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              )}
              <AvatarFallback className="text-xs">
                {post.author.displayName.slice(0, 2)}
              </AvatarFallback>
            </Avatar>
          </ProfileHoverLink>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="flex flex-1 flex-wrap items-baseline gap-x-2 text-sm">
              <ProfileHoverLink
                handle={post.author.handle}
                className="font-semibold hover:underline underline-offset-4"
              >
                <DisplayName user={post.author} />
              </ProfileHoverLink>
              <TwitchLive handle={post.author.handle} />
              <ProfileHoverLink
                handle={post.author.handle}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                @{post.author.handle}
              </ProfileHoverLink>
              <Link
                to={`/posts/${post.id}`}
                className="text-xs text-muted-foreground"
                aria-label="Open post"
                aria-disabled={optimistic || undefined}
                tabIndex={optimistic ? -1 : undefined}
                onClick={(event) => {
                  if (optimistic) event.preventDefault();
                }}
              >
                <PostTime createdAt={post.createdAt} />
              </Link>
              {post.editedAt && (
                <EditHistory postId={post.id} editedAt={post.editedAt} />
              )}
            </div>
            {mine && (
              <div className="-my-1.5 flex shrink-0 gap-0.5">
                {editing ? (
                  <>
                    <IconButton
                      label="Save changes"
                      size="icon-sm"
                      disabled={busy || !changed || !validCaption}
                      onClick={save}
                    >
                      <Check />
                    </IconButton>
                    <IconButton
                      label="Cancel editing"
                      size="icon-sm"
                      disabled={busy}
                      onClick={closeEditor}
                    >
                      <X />
                    </IconButton>
                  </>
                ) : (
                  <ActionMenu
                    title="Post options"
                    hideTitle
                    trigger={
                      <IconButton label="Post options" size="icon-sm" aria-haspopup="menu" disabled={busy || optimistic}>
                        <Ellipsis />
                      </IconButton>
                    }
                    items={[
                      ...(translatable ? [translateAction] : []),
                      ...(editable
                        ? [{ kind: "action" as const, icon: Pencil, label: "Edit post", onClick: startEditing }]
                        : []),
                      ...(pinnable && !post.parentId
                        ? [
                            {
                              kind: "action" as const,
                              icon: post.pinned ? PinOff : Pin,
                              label: post.pinned ? "Unpin from profile" : "Pin to profile",
                              onClick: () => feed.togglePin(post),
                            },
                          ]
                        : []),
                      {
                        kind: "action" as const,
                        icon: post.saved ? BookmarkOff : Bookmark,
                        label: post.saved ? "Unsave post" : "Save post",
                        onClick: () => feed.toggleSave(post),
                      },
                      {
                        kind: "action" as const,
                        icon: Trash2,
                        label: "Delete post",
                        destructive: true,
                        onClick: () => setConfirmDelete(true),
                      },
                    ]}
                  />
                )}
              </div>
            )}
            {feed.canPost && !mine && !optimistic && (
              <ReportMenu
                className="-my-1.5 shrink-0"
                label="Post options"
                actions={[
                  ...(translatable
                    ? [{
                        label: translateAction.label,
                        icon: Languages,
                        immediate: true,
                        onSelect: translation.toggle,
                      }]
                    : []),
                  {
                    label: post.saved ? "Unsave post" : "Save post",
                    icon: post.saved ? BookmarkOff : Bookmark,
                    immediate: true,
                    onSelect: () => void feed.toggleSave(post),
                  },
                  copyLinkAction(`/posts/${post.id}`),
                  ...(explainable
                    ? [{ label: "Why am I seeing this?", icon: Info, immediate: true, onSelect: () => setExplaining(true) }]
                    : []),
                ]}
                follow={{ handle: post.author.handle }}
                block={{ id: post.author.id, handle: post.author.handle }}
                subject={{
                  type: "post",
                  id: post.id,
                  kind: post.parentId ? "reply" : post.quote ? "quote" : "post",
                }}
              />
            )}
          </div>
          {replyContext && post.replyTo && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Replying to{" "}
              <MentionLink handle={post.replyTo.handle}>
                @{post.replyTo.handle}
              </MentionLink>
            </p>
          )}
          {editing ? (
            <div className="mt-2 space-y-2">
              <label htmlFor={editorId} className="sr-only">
                Edit post
              </label>
              <MentionTextarea
                id={editorId}
                limitPostBlankLines
                aria-describedby={editorHelpId}
                aria-invalid={!validCaption}
                autoFocus
                rows={3}
                emojis="plain"
                className="max-h-96 resize-y text-sm leading-relaxed"
                value={content}
                onValueChange={setContent}
                disabled={busy}
                onChange={(event) => setContent(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !busy) {
                    event.preventDefault();
                    closeEditor();
                  }
                  if (
                    event.key === "Enter" &&
                    (event.ctrlKey || event.metaKey) &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    if (!event.repeat) save();
                  }
                }}
              />
              <div
                id={editorHelpId}
                className="flex justify-between gap-3 text-xs text-muted-foreground"
              >
                <p>
                  {!length && !hasAttachment
                    ? "Write something before saving."
                    : length > 2000
                      ? `Remove ${length - 2000} characters to save.`
                      : null}
                </p>
                <span
                  className={`ml-auto shrink-0 tabular-nums ${length > 2000 ? "text-destructive" : ""}`}
                >
                  {length.toLocaleString()}/2,000
                </span>
              </div>
            </div>
          ) : (
            post.content && (
              <>
              <PostText
                key={`${post.id}:${post.editedAt ?? ""}:${translation.shown ? translation.result?.text : post.content}`}
                post={translation.shown && translation.result ? { ...post, content: translation.result.text } : post}
                previewExternalLinks={!optimistic && !translation.shown}
                collapsible={!focused}
                className={cn(
                  "mt-2 whitespace-pre-wrap break-words",
                  jumbo > 0 && jumbo <= JUMBO_MAX
                    ? jumbo <= 6
                      ? "text-5xl leading-tight"
                      : "text-3xl leading-snug"
                    : cn("leading-relaxed", focused ? "text-base" : "text-sm"),
                )}
              />
              {(translation.shown || translation.status === "loading" || translation.status === "error") && (
                <p role="status" className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <Languages aria-hidden="true" className="size-3.5" />
                  {translation.status === "loading" ? "Translating..." : translation.status === "error" ? translation.error : (
                    <>
                      {translation.result?.translated
                        ? `Translated${translation.result.source ? ` from ${languageName(translation.result.source)}` : ""}.`
                        : "Already in your language."}
                      <button
                        type="button"
                        className="font-medium underline underline-offset-2 hover:text-foreground"
                        onClick={translation.hide}
                      >
                        Show original
                      </button>
                    </>
                  )}
                </p>
              )}
              </>
            )
          )}
          {post.voice && (
            <PublishedVoicePlayer
              url={post.voice.url}
              durationMs={post.voice.durationMs}
              peaks={post.voice.waveform}
              name={post.voice.name}
              uploaded={post.voice.kind === "audio"}
              pending={optimistic}
              postId={post.id}
              authorName={post.author.displayName}
            />
          )}
          {post.gif && (
            <img
              src={gifMediaUrl(post.gif.url)}
              alt={post.gif.title}
              loading="lazy"
              decoding="async"
              className="mt-2 max-h-96 w-auto max-w-full rounded-xl object-contain"
            />
          )}
          {post.song && <SongCard song={post.song} playbackKey={post.id} />}
          <PostImages ids={post.imageIds} images={post.images} />
          {post.quote && <QuotedPostCard quote={post.quote} />}
          {post.voiceChat && (
            <PostVoiceChat
              postId={post.id}
              title={post.content}
              chat={post.voiceChat}
              canJoin={feed.canPost && !optimistic}
            />
          )}
          {post.poll && (
            <PostPoll
              postId={post.id}
              poll={post.poll}
              viewerId={feed.viewerId}
              live={!optimistic && !feed.sessionLoading}
              promptLogin={!optimistic && !feed.sessionLoading && !feed.authenticated}
              canVote={feed.canPost && !optimistic}
              voting={feed.isVoting(post)}
              onVote={(optionIndex) => feed.vote(post, optionIndex)}
            />
          )}
          {!post.voiceChat && <PostActions post={post} feed={feed} />}
          {post.friendLikes > 0 && (
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <AvatarCircles
                size="sm"
                people={post.friendLikers}
                extra={Math.max(0, post.friendLikes - post.friendLikers.length)}
              />
              <span>
                {post.friendLikes.toLocaleString()}{" "}
                {post.friendLikes === 1 ? "friend" : "friends"} liked this post
              </span>
            </div>
          )}
        </div>
      </div>
      {explainable && explainMounted && (
        <WhyThisPostDialog
          open={explaining}
          onOpenChange={setExplaining}
          surface={explainSurface}
          authorHandle={post.author.handle}
          repost={repost}
        />
      )}
      {deleteMounted && (
        <ConfirmationDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Delete this post?"
          description="This permanently deletes the post and all replies in its thread. This action cannot be undone."
          confirmLabel="Delete post"
          destructive
          error={feed.error}
          onConfirm={() => feed.deletePost(post)}
        />
      )}
    </article>
  );
}

function PostTime({ createdAt }: { createdAt: string }) {
  const now = useNow();
  return (
    <time dateTime={createdAt} title={new Date(createdAt).toLocaleString()}>
      {timeAgo(createdAt, now)}
    </time>
  );
}

function useBefore(deadline: string | undefined) {
  const [passed, setPassed] = useState<string | null>(null);
  useEffect(() => {
    if (deadline === undefined) return;
    const left = Math.max(0, Date.parse(deadline) - Date.now());
    const timer = window.setTimeout(() => setPassed(deadline), Math.min(left, 2 ** 31 - 1));
    return () => window.clearTimeout(timer);
  }, [deadline]);
  return deadline !== undefined && passed !== deadline;
}
