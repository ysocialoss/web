import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { ArrowUp, AudioLines, ChartNoAxesColumn, Disc3, Ellipsis, NotepadText, Plus, Save, X } from "lucide-react";
import { flushSync } from "react-dom";
import { ActionMenu } from "@/components/ui/action-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { LoginDialogContent } from "@/features/auth/login-dialog-content";
import { MentionTextarea } from "./mention-textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { FeedState } from "./use-feed";
import { GifPicker } from "@/features/gifs/gif-picker";
import { SongCard } from "@/features/songs/song-card";
import { SongPicker } from "@/features/songs/song-picker";
import { stopVoiceFor } from "@/lib/voice-playback";
import { EASTER_EGG_GIF, useEasterEggChord } from "@/features/gifs/easter-egg";
import {
  api,
  errorMessage,
  pollDraftSchema,
  type GifSearchItem,
  type Song,
  type PollDraft,
  type Post,
  type PostDraft,
  type VoiceDraft, gifMediaUrl } from "@/lib/api";
import { toast } from "@/components/ui/toast-manager";
import { DraftLeaveGuard } from "./draft-leave-guard";
import { DraftsMenu } from "./drafts-menu";
import {
  deletePostDraft,
  forgetPostDraft,
  refreshPostDrafts,
  savePostDraft,
  usePostDrafts,
} from "./post-drafts";
import { QuotedPostCard } from "./quoted-post";
import { QuoteText, pickQuote, type ComposerQuote } from "./composer-quote";
import { quoteOf } from "./quote";
import { audioUploadAccept, isAudioUpload, VoiceRecorder, type VoiceRecorderHandle } from "./voice-recorder";
import { VoiceChatFields, voiceChatDraftReady, type VoiceChatDraft } from "./voice-chat-fields";
import { joinVoiceChat, noteVoiceChatFailure, useVoiceChatsAvailable } from "@/lib/voice-chat";
import { ImageCropDialog } from "@/components/image-crop-dialog";
import { postImageAccept, usePostImageDrafts } from "./post-image-drafts";
import { renderShortcodes } from "@/lib/emoji";
import { useEmojiIndex } from "@/lib/use-emoji-index";
import {
  TopicSuggestionList,
  topicOptionId,
  useTopicSuggestions,
} from "./topic-suggestions";

export type QuoteOptions = {
  /** Compose a quote of this post instead of an ordinary post. */
  quote?: Post;
  autoFocus?: boolean;
  /** Called right after the quote is handed off for sending. */
  onSubmitted?: () => void;
  /** Called once the server has saved the quote. */
  onConfirmed?: (post: Post) => void;
  onDraftSaved?: () => void;
};

export function PostComposer({
  feed,
  placeholder = "What's on your mind?",
  topics = true,
  dropUp = false,
  inspire = false,
  drafts = false,
  ...quoting
}: {
  feed: FeedState;
  placeholder?: string;
  inspire?: boolean;
  drafts?: boolean;
  /** Offer #topic completion. */
  topics?: boolean;
  /** Open suggestion lists above the field (for composers pinned to the bottom). */
  dropUp?: boolean;
} & QuoteOptions) {
  const [quote] = useState<ComposerQuote | null>(() => (inspire ? pickQuote() : null));
  if (!feed.sessionLoading && !feed.authenticated) {
    return (
      <Dialog>
        <DialogTrigger
          render={
            <button
              type="button"
              aria-label={quote ? placeholder : undefined}
              className="mx-auto block w-full max-w-xl rounded-[1.75rem] bg-muted px-4 py-4 text-left text-sm leading-5 text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring sm:px-5 md:text-base md:leading-6"
            />
          }
        >
          {quote ? <QuoteText quote={quote} marquee /> : placeholder}
        </DialogTrigger>
        <LoginDialogContent
          title="Log in to post"
          description="Sign in with CNS to share what's on your mind."
        />
      </Dialog>
    );
  }
  return (
    <AuthenticatedPostComposer
      key={feed.viewerId}
      feed={feed}
      placeholder={placeholder}
      topics={topics}
      dropUp={dropUp}
      inspire={inspire}
      drafts={drafts}
      initialQuote={quote}
      {...quoting}
    />
  );
}

const LIMIT = 2000;
// The ring only shows up once the end is in sight.
const RING_FROM = 1600;
const MAX_HEIGHT = 240;

/** A small ring that fills and shifts from yellow to red as the limit nears. */
function LimitRing({ length }: { length: number }) {
  const progress = Math.min(
    1,
    Math.max(0, (length - RING_FROM) / (LIMIT - RING_FROM)),
  );
  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const hue = 95 - 70 * progress;
  const visible = length >= RING_FROM;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={`flex size-6 shrink-0 items-center justify-center transition-opacity duration-200 ${visible ? "opacity-100" : "pointer-events-none opacity-0"}`}
          />
        }
      >
        <svg
          viewBox="0 0 20 20"
          className="size-5 -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="10"
            cy="10"
            r={radius}
            fill="none"
            strokeWidth="2.5"
            className="stroke-foreground/15"
          />
          <circle
            cx="10"
            cy="10"
            r={radius}
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
            style={{ stroke: `oklch(0.8 0.19 ${hue})` }}
            className="transition-[stroke-dashoffset,stroke] duration-150"
          />
        </svg>
      </TooltipTrigger>
      <TooltipContent>
        {length.toLocaleString()} / {LIMIT.toLocaleString()}
      </TooltipContent>
    </Tooltip>
  );
}

function snapshotOf(
  text: string,
  gif: { url: string } | null,
  poll: PollDraft | null,
  imageIds: string[],
  voiceToken: string | null,
  songId: number | null,
) {
  return JSON.stringify([text, gif?.url ?? null, poll, imageIds, voiceToken, songId]);
}
const EMPTY_SNAPSHOT = snapshotOf("", null, null, [], null, null);

function AuthenticatedPostComposer({
  feed,
  placeholder,
  topics,
  dropUp,
  inspire,
  drafts,
  initialQuote,
  quote,
  autoFocus,
  onSubmitted,
  onConfirmed,
  onDraftSaved,
}: {
  feed: FeedState;
  placeholder: string;
  topics: boolean;
  dropUp: boolean;
  inspire: boolean;
  drafts: boolean;
  initialQuote: ComposerQuote | null;
} & QuoteOptions) {
  const [inspiration, setInspiration] = useState(initialQuote);
  const [published, setPublished] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [song, setSong] = useState<Song | null>(null);
  const images = usePostImageDrafts(feed.viewerId);
  const voiceRecorder = useRef<VoiceRecorderHandle>(null);
  const attachmentInput = useRef<HTMLInputElement>(null);
  const [gif, setGif] = useState<GifSearchItem | null>(null);
  const [poll, setPoll] = useState<PollDraft | null>(null);
  const [voice, setVoice] = useState<VoiceDraft>();
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceKey, setVoiceKey] = useState(0);
  const [voiceChat, setVoiceChat] = useState<VoiceChatDraft | null>(null);
  const [startingChat, setStartingChat] = useState(false);
  // Kept here, not in the feed state: typing must not re-render every post.
  const [draft, setDraft] = useState("");
  const [height, setHeight] = useState<number>();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const scrolls = (height ?? 0) > MAX_HEIGHT;
  const helpId = useId();
  const suggestionsId = useId();
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const pendingCaret = useRef<number | null>(null);
  const suggestions = useTopicSuggestions(
    draft,
    caret,
    topics && focused && feed.canPost,
  );
  const emojiIndex = useEmojiIndex(focused);
  const finalDraft = emojiIndex ? renderShortcodes(draft, emojiIndex) : draft;
  const length = Array.from(finalDraft.trim()).length;
  const parsedPoll = poll ? pollDraftSchema.safeParse(poll) : null;
  const draftsEnabled = drafts && !quote && feed.canPost;
  const savedDrafts = usePostDrafts(draftsEnabled ? feed.viewerId : null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const voiceChatsAvailable = useVoiceChatsAvailable();
  const [baseline, setBaseline] = useState(EMPTY_SNAPSHOT);
  const hasContent =
    draft.trim() !== "" || gif !== null || song !== null || poll !== null || images.cards.length > 0 || voice !== undefined;
  const dirty =
    draftsEnabled &&
    hasContent &&
    snapshotOf(draft, gif, poll, images.ids, voice?.token ?? null, song?.id ?? null) !== baseline;
  const canSaveDraft =
    draftsEnabled && hasContent && voiceChat === null && voice === undefined && !voiceBusy && !images.busy && length <= LIMIT;
  // A voice chat post is a title only: no media, poll or quote.
  const chatValid =
    voiceChat !== null &&
    feed.canPost &&
    !startingChat &&
    !quote &&
    length > 0 &&
    length <= LIMIT &&
    gif === null &&
    song === null &&
    poll === null &&
    voice === undefined &&
    images.ids.length === 0 &&
    voiceChatDraftReady(voiceChat);
  const valid = voiceChat !== null ? chatValid :
    feed.canPost &&
    !voiceBusy &&
    !images.busy &&
    (length > 0 || gif !== null || song !== null || poll !== null || voice !== undefined || images.ids.length > 0) &&
    length <= LIMIT &&
    (parsedPoll === null || parsedPoll.success);

  // A hidden copy of the text measures how tall the field needs to be, so the
  // visible one can animate between heights (field-sizing cannot transition).
  useLayoutEffect(() => {
    const copy = mirror.current;
    if (!copy) return;
    const update = () => setHeight(copy.offsetHeight || undefined);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(copy);
    return () => observer.disconnect();
  }, []);

  // After a completion rewrites the text, put the caret behind the topic.
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    textarea.current?.setSelectionRange(
      pendingCaret.current,
      pendingCaret.current,
    );
    pendingCaret.current = null;
  }, [draft]);

  useEffect(() => {
    if (autoFocus) textarea.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!published) return;
    const timer = setTimeout(() => setPublished(false), 2000);
    return () => clearTimeout(timer);
  }, [published]);

  function pickTopic(name: string) {
    const completed = suggestions.complete(name);
    if (!completed) return;
    pendingCaret.current = completed.caret;
    setCaret(completed.caret);
    setDraft(completed.text);
    textarea.current?.focus();
  }

  const easterEgg = useEasterEggChord(attachEasterEgg);
  function attachEasterEgg(before: { value: string; start: number } | null) {
    if (before) {
      setDraft(before.value);
      setCaret(before.start);
      pendingCaret.current = before.start;
    }
    setGif(EASTER_EGG_GIF);
  }

  function resetComposer(discardImages: boolean) {
    if (discardImages) images.replace([]);
    else images.handOff();
    setDraft("");
    setGif(null);
    removeSong();
    setPoll(null);
    setVoice(undefined);
    setVoiceKey((key) => key + 1);
    setDraftId(null);
    setBaseline(EMPTY_SNAPSHOT);
  }

  function removeSong() {
    if (song) stopVoiceFor(`song:composer:${song.id}`);
    setSong(null);
  }

  async function saveDraft() {
    if (!feed.viewerId || !canSaveDraft || savingDraft) return false;
    setSavingDraft(true);
    try {
      await savePostDraft(
        feed.viewerId,
        {
          content: draft,
          gif: gif
            ? { url: gif.url, previewUrl: gif.previewUrl, title: gif.title, width: gif.width, height: gif.height }
            : null,
          poll,
          songId: song?.id ?? null,
          imageIds: images.ids,
        },
        draftId ?? undefined,
      );
      resetComposer(false);
      onDraftSaved?.();
      return true;
    } catch (cause) {
      toast.add({ type: "error", title: "Draft wasn't saved", description: errorMessage(cause) });
      return false;
    } finally {
      setSavingDraft(false);
    }
  }

  async function discardPost() {
    if (draftId) await deletePostDraft(draftId).catch(() => {});
    resetComposer(true);
  }

  async function openDraft(picked: PostDraft) {
    if (!feed.viewerId) return;
    if (dirty && (!canSaveDraft || !(await saveDraft()))) {
      toast.add({
        type: "error",
        title: "Your current post is still open",
        description: "Save it as a draft or discard it before opening another draft.",
      });
      return;
    }
    let chosen: PostDraft;
    try {
      const fresh = (await refreshPostDrafts(feed.viewerId)).find((item) => item.id === picked.id);
      if (!fresh) {
        toast.add({ type: "error", title: "This draft no longer exists" });
        return;
      }
      chosen = fresh;
    } catch {
      chosen = picked;
    }
    const loadedGif = chosen.gif ? { id: chosen.id, ...chosen.gif } : null;
    images.replace(chosen.imageIds);
    pendingCaret.current = chosen.content.length;
    setCaret(chosen.content.length);
    setDraft(chosen.content);
    setGif(loadedGif);
    setSong(chosen.song);
    setPoll(chosen.poll);
    setVoice(undefined);
    setVoiceKey((key) => key + 1);
    setDraftId(chosen.id);
    setBaseline(snapshotOf(chosen.content, loadedGif, chosen.poll, chosen.imageIds, null, chosen.song?.id ?? null));
    textarea.current?.focus();
    if (chosen.imageIds.length) return;
    try {
      await deletePostDraft(chosen.id);
      setDraftId(null);
      setBaseline(EMPTY_SNAPSHOT);
    } catch (cause) {
      toast.add({ type: "error", title: "Draft wasn't removed", description: errorMessage(cause) });
    }
  }

  async function removeDraft(removed: PostDraft) {
    try {
      await deletePostDraft(removed.id);
      if (removed.id === draftId) {
        setDraftId(null);
        setBaseline(EMPTY_SNAPSHOT);
      }
    } catch (cause) {
      toast.add({ type: "error", title: "Draft wasn't deleted", description: errorMessage(cause) });
    }
  }

  async function startVoiceChat(chat: VoiceChatDraft) {
    setStartingChat(true);
    try {
      const { post } = await api.publish(
        finalDraft.trim(), crypto.randomUUID(), undefined, undefined, undefined, undefined, [], undefined, undefined,
        { audience: chat.audience, inviteeIds: chat.invitees.map(({ id }) => id) },
      );
      // Clear the composer before navigating: the leave guard reads the state of this
      // render, so an unflushed draft would block the move to the new post.
      // A saved draft that became this voice chat is used up, like a published post.
      if (draftId) {
        forgetPostDraft(draftId);
        void deletePostDraft(draftId).catch(() => {});
      }
      flushSync(() => {
        setVoiceChat(null);
        setDraft("");
        setDraftId(null);
        setBaseline(EMPTY_SNAPSHOT);
      });
      textarea.current?.blur();
      void joinVoiceChat({ postId: post.id, title: post.content, hostId: post.author.id });
    } catch (cause) {
      noteVoiceChatFailure(cause);
      toast.add({ type: "error", title: "Voice chat wasn't started", description: errorMessage(cause) });
    } finally {
      setStartingChat(false);
    }
  }

  function publish() {
    if (!valid) return;
    if (voiceChat) {
      void startVoiceChat(voiceChat);
      return;
    }
    const publishedDraft = draftId;
    const started = quote
      ? feed.publishQuote(quote, finalDraft, gif, parsedPoll?.data, onConfirmed, voice, images.ids, song)
      : feed.publishPost(
          finalDraft,
          gif,
          parsedPoll?.data,
          voice,
          images.ids,
          publishedDraft ? () => void deletePostDraft(publishedDraft).catch(() => {}) : undefined,
          song,
        );
    if (!started) return;
    if (publishedDraft) {
      forgetPostDraft(publishedDraft);
      setDraftId(null);
    }
    setBaseline(EMPTY_SNAPSHOT);
    images.handOff();
    onSubmitted?.();
    setVoice(undefined);
    setVoiceKey((key) => key + 1);
    setGif(null);
    removeSong();
    setPoll(null);
    textarea.current?.blur();
    setDraft("");
    setPublished(true);
    if (inspire) setInspiration((current) => pickQuote(current));
  }

  const voiceChatBlocked =
    !feed.canPost || gif !== null || song !== null || poll !== null || voice !== undefined || voiceBusy || images.cards.length > 0;
  const moreItems: ComponentProps<typeof ActionMenu>["items"] = [
    {
      kind: "action",
      label: song ? "Change song" : "Add song",
      icon: Disc3,
      disabled: !feed.canPost,
      onClick: () => setSongPickerOpen(true),
    },
    ...(poll
      ? []
      : [
          {
            kind: "action" as const,
            label: "Add poll",
            icon: ChartNoAxesColumn,
            disabled: !feed.canPost,
            onClick: () => setPoll({ title: "", options: ["", ""], anonymous: false }),
          },
        ]),
    ...(!quote && voiceChatsAvailable
      ? [
          {
            kind: "action" as const,
            label: "Start voice chat",
            icon: AudioLines,
            disabled: voiceChatBlocked,
            onClick: () => setVoiceChat({ audience: "friends", invitees: [] }),
          },
        ]
      : []),
    ...(draftsEnabled && savedDrafts.length > 0
      ? [
          {
            kind: "action" as const,
            label: "Drafts",
            icon: NotepadText,
            disabled: savingDraft,
            onClick: () => setDraftsOpen(true),
          },
        ]
      : []),
  ];
  const textClass = "py-1.5 text-base leading-6 md:text-base";
  return (
    <>
    {draftsEnabled && (
      <DraftLeaveGuard
        dirty={dirty}
        canSave={canSaveDraft}
        unsavable={voiceChat ? "Voice chats can't be saved in drafts." : voice?.kind === "audio" ? "Audio files can't be saved in drafts." : "Voice messages can't be saved in drafts."}
        saving={savingDraft}
        onSave={saveDraft}
        onDiscard={discardPost}
      />
    )}
    <Dialog open={gifPickerOpen} onOpenChange={setGifPickerOpen}>
      {/* Equal 8px padding above, below and right of the buttons (36px). */}
      <div className="relative mx-auto w-full max-w-xl">
        <form
          className="flex w-full flex-wrap items-end gap-2 rounded-[1.75rem] bg-muted p-2 pl-4 transition-shadow focus-within:ring-1 focus-within:ring-border sm:pl-5"
          aria-label="Post composer"
          onKeyDown={feed.canPost ? easterEgg.onKeyDown : undefined}
          onKeyUp={easterEgg.onKeyUp}
          onPaste={(event) => {
            if (!feed.canPost) return;
            const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
            if (!files.length) return;
            if (!event.clipboardData.getData("text/plain")) event.preventDefault();
            void images.add(files);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            publish();
          }}
        >
          <div className={voiceChat ? "hidden" : "contents"}>
          {gif && (
            <div className="w-full pt-2">
              <div className="relative w-fit max-w-full">
                <img
                  src={gifMediaUrl(gif.previewUrl)}
                  alt={gif.title}
                  className="max-h-40 max-w-full rounded-xl"
                />
                <IconButton
                  label="Remove GIF"
                  type="button"
                  size="icon-sm"
                  className="absolute top-1 right-1 rounded-full bg-background"
                  onClick={() => {
                    setGif(null);
                    textarea.current?.focus();
                  }}
                >
                  <X />
                </IconButton>
              </div>
            </div>
          )}
          {song && (
            <div className="w-full pt-2 pr-1">
              <div className="relative">
                <SongCard song={song} playbackKey="composer" watchLinks={false} className="mt-0 bg-background/60" />
                <IconButton
                  label="Remove song"
                  type="button"
                  size="icon-sm"
                  className="absolute -top-2 -right-2 size-6 rounded-full bg-background shadow-sm ring-1 ring-border"
                  onClick={() => {
                    removeSong();
                    textarea.current?.focus();
                  }}
                >
                  <X />
                </IconButton>
              </div>
            </div>
          )}
          {images.cards.length > 0 && (
            <div className="flex w-full flex-wrap gap-2 pt-2">
              {images.cards.map((image, index) => (
                <div key={image.previewUrl} className="relative size-20 overflow-hidden rounded-xl bg-background">
                  {image.status === "ready" ? (
                    <button type="button" aria-label={`Edit image ${index + 1}`}
                      className="size-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => void images.edit(image)}>
                      <img src={image.previewUrl} alt={`Attached image ${index + 1}`}
                        className="size-full object-cover" />
                    </button>
                  ) : (
                    <img src={image.previewUrl} alt={`Attached image ${index + 1}`}
                      className="size-full object-cover" />
                  )}
                  {image.status === "checking" ? (
                    <div className="absolute inset-0 grid place-items-center bg-black/40 text-white">
                      <Spinner className="size-5 motion-reduce:animate-none" aria-label={`Checking image ${index + 1}`} />
                    </div>
                  ) : (
                    <IconButton type="button" label={`Remove image ${index + 1}`} size="icon-sm"
                      className="absolute top-1 right-1 rounded-full bg-background"
                      onClick={() => images.remove(image)}>
                      <X />
                    </IconButton>
                  )}
                </div>
              ))}
            </div>
          )}
          <ImageCropDialog file={images.editing} allowOriginal={false} confirmLabel="Save" onCancel={images.cancelEdit} onConfirm={(file) => void images.confirmEdit(file)} />
          {images.error && <p role="alert" className="w-full break-words text-sm text-destructive">{images.error}</p>}
          <div
            className="relative min-h-9 min-w-0 flex-1 basis-[calc(100%-0.5rem)] transition-[height] duration-200 ease-out"
            style={{
              height: height ? Math.min(height, MAX_HEIGHT) : undefined,
            }}
          >
            <div
              ref={mirror}
              aria-hidden="true"
              className={`pointer-events-none invisible absolute inset-x-0 top-0 min-h-9 break-words whitespace-pre-wrap ${textClass}`}
            >
              {draft || (inspiration ? <QuoteText quote={inspiration} /> : " ")}
              {(draft || !inspiration) && "\u200b"}
            </div>
            <MentionTextarea
              ref={textarea}
              aria-label={placeholder.replace("…", "")}
              aria-describedby={helpId}
              limitPostBlankLines
              aria-controls={suggestions.open ? suggestionsId : undefined}
              aria-activedescendant={
                suggestions.open && suggestions.index >= 0
                  ? topicOptionId(suggestionsId, suggestions.index)
                  : undefined
              }
              placeholder={inspiration ? undefined : placeholder}
              rows={1}
              value={draft}
              onValueChange={setDraft}
              topics={topics}
              dropUp={dropUp}
              wrapperClassName="relative h-full"
              disabled={!feed.canPost}
              onChange={(event) => {
                setPublished(false);
                setDraft(event.target.value);
                setCaret(event.target.selectionStart);
              }}
              onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(event) => {
                if (suggestions.open && !event.nativeEvent.isComposing) {
                  const chosen =
                    suggestions.items[Math.max(suggestions.index, 0)];
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    suggestions.move(event.key === "ArrowDown" ? 1 : -1);
                    return;
                  }
                  if (
                    (event.key === "Tab" && !event.shiftKey) ||
                    (event.key === "Enter" &&
                      !event.ctrlKey &&
                      !event.metaKey &&
                      !event.shiftKey &&
                      suggestions.index >= 0)
                  ) {
                    event.preventDefault();
                    pickTopic(chosen.name);
                    return;
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    suggestions.dismiss();
                    return;
                  }
                }
                if (
                  event.key === "Enter" &&
                  (event.ctrlKey || event.metaKey) &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  if (!event.repeat) publish();
                }
                if (event.key === "Escape" && !draft) {
                  event.currentTarget.blur();
                }
              }}
              style={{ overflowY: scrolls ? "auto" : "hidden" }}
              className={`absolute inset-0 h-full min-h-0 resize-none field-sizing-fixed rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent ${textClass}`}
            />
            {inspiration && !draft && (
              <p
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 break-words ${textClass}`}
              >
                <QuoteText quote={inspiration} marquee />
              </p>
            )}
          </div>
          {poll && (
            <PollFields
              poll={poll}
              onChange={setPoll}
              onRemove={() => {
                setPoll(null);
                textarea.current?.focus();
              }}
              disabled={!feed.canPost}
            />
          )}
          <VoiceRecorder
            key={voiceKey}
            ref={voiceRecorder}
            userId={feed.viewerId}
            disabled={!feed.canPost}
            onChange={setVoice}
            onBusyChange={setVoiceBusy}
            renderToolbar={(recordButton) => (
              <div className="-ml-2 flex shrink-0 basis-[calc(100%+0.5rem)] items-center gap-0.5">
                <input ref={attachmentInput} type="file" hidden multiple
                  accept={`${postImageAccept},${audioUploadAccept}`}
                  aria-label="Choose images or audio"
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = "";
                    const audio = files.filter(isAudioUpload);
                    void images.add(files.filter((file) => !isAudioUpload(file)));
                    if (audio.length) voiceRecorder.current?.uploadFiles(audio);
                  }} />
                <IconButton
                  label="Attach images or audio"
                  type="button"
                  className="rounded-full text-muted-foreground"
                  disabled={!feed.canPost || images.busy || (images.full && (voice !== undefined || voiceBusy))}
                  onClick={() => attachmentInput.current?.click()}
                >
                  <Plus aria-hidden="true" />
                </IconButton>
                <DialogTrigger
                  render={
                    <IconButton
                      label={gif ? "Change GIF" : "Add GIF"}
                      type="button"
                      disabled={!feed.canPost}
                      className="rounded-full text-muted-foreground"
                    />
                  }
                >
                  <span className="text-[10px] font-semibold">GIF</span>
                </DialogTrigger>
                {recordButton}
                {moreItems.length > 0 && (
                  <ActionMenu
                    title="More"
                    hideTitle
                    items={moreItems}
                    trigger={
                      <IconButton
                        label="More"
                        type="button"
                        className="rounded-full text-muted-foreground"
                      >
                        <Ellipsis aria-hidden="true" />
                      </IconButton>
                    }
                  />
                )}
                <div className="ml-auto flex items-center gap-1">
                  <LimitRing length={length} />
                  {draftsEnabled && (
                    <IconButton
                      label={voice ? `${voice.kind === "audio" ? "Audio files" : "Voice messages"} can't be saved in drafts` : "Save draft"}
                      type="button"
                      className="rounded-full text-muted-foreground"
                      disabled={!canSaveDraft || savingDraft}
                      onClick={() => void saveDraft()}
                    >
                      <Save aria-hidden="true" />
                    </IconButton>
                  )}
                  <IconButton
                    label={quote ? "Publish quote" : voiceChat ? "Start voice chat now" : "Publish post"}
                    type="submit"
                    variant="default"
                    className="rounded-full"
                    disabled={!valid}
                  >
                    <ArrowUp />
                  </IconButton>
                </div>
              </div>
            )}
          />
          </div>
          {voiceChat && (
            <VoiceChatFields
              value={voiceChat}
              onChange={setVoiceChat}
              onRemove={() => setVoiceChat(null)}
              title={draft}
              onTitleChange={setDraft}
              maxTitleLength={LIMIT}
              canOpen={chatValid}
              viewerId={feed.viewerId}
              disabled={!feed.canPost || startingChat}
            />
          )}
          <p id={helpId} className="sr-only">
            {feed.canPost
              ? "Enter adds a new line. Press Ctrl+Enter or Command+Enter to post. Maximum 2000 characters."
              : "Sign in and complete your profile to post or reply."}
            {length >= RING_FROM &&
              ` ${LIMIT - length >= 0 ? `${LIMIT - length} characters left.` : `${length - LIMIT} characters over the limit.`}`}
          </p>
          <p role="status" className="sr-only">
            {published ? "Post added" : ""}
          </p>
        </form>
        {quote && (
          <QuotedPostCard quote={quoteOf(quote)} interactive={false} className="mx-1" />
        )}
        <TopicSuggestionList
          id={suggestionsId}
          suggestions={suggestions}
          dropUp={dropUp}
          onPick={pickTopic}
        />
        <p role="status" className="sr-only">
          {suggestions.open
            ? `${suggestions.items.length} topic suggestions. Use the arrow keys to choose and Tab to insert.`
            : ""}
        </p>
      </div>
      {gifPickerOpen && (
        <GifPicker
          infiniteScroll
          onSelect={(item) => {
            setGif(item);
            setGifPickerOpen(false);
          }}
        />
      )}
    </Dialog>
    {draftsEnabled && (
      <DraftsMenu
        drafts={savedDrafts}
        open={draftsOpen}
        onOpenChange={setDraftsOpen}
        onPick={(picked) => void openDraft(picked)}
        onDelete={(removed) => void removeDraft(removed)}
      />
    )}
    <Dialog open={songPickerOpen} onOpenChange={setSongPickerOpen}>
      {songPickerOpen && (
        <SongPicker
          onSelect={(picked) => {
            removeSong();
            setSong(picked);
            setSongPickerOpen(false);
          }}
        />
      )}
    </Dialog>
    </>
  );
}

function PollFields({
  poll,
  onChange,
  onRemove,
  disabled,
}: {
  poll: PollDraft;
  onChange: (poll: PollDraft) => void;
  onRemove: () => void;
  disabled: boolean;
}) {
  const labels = poll.options.map((option) => option.trim().toLowerCase());
  const duplicates = labels.some((label, index) => label && labels.indexOf(label) !== index);
  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 w-full space-y-2 rounded-2xl border border-border bg-background p-3 text-sm"
    >
      <legend className="sr-only">Poll</legend>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <ChartNoAxesColumn className="size-4 text-muted-foreground" aria-hidden="true" />
          Poll
        </div>
        <IconButton
          label="Remove poll"
          type="button"
          size="icon-sm"
          className="-mr-1 rounded-full text-muted-foreground"
          disabled={disabled}
          onClick={onRemove}
        >
          <X />
        </IconButton>
      </div>
      <Input
        aria-label="Poll title (required)"
        placeholder="Poll title"
        required
        autoFocus
        maxLength={120}
        value={poll.title}
        onChange={(event) => onChange({ ...poll, title: event.target.value })}
      />
      {poll.options.map((option, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <Input
            aria-label={`Option ${index + 1}`}
            placeholder={`Option ${index + 1}`}
            required
            maxLength={80}
            value={option}
            aria-invalid={Boolean(labels[index] && labels.indexOf(labels[index]) !== index)}
            onChange={(event) => {
              const options = [...poll.options];
              options[index] = event.target.value;
              onChange({ ...poll, options });
            }}
          />
          {index >= 2 && index === poll.options.length - 1 && (
            <IconButton
              label="Remove last option"
              type="button"
              size="icon-sm"
              className="rounded-full text-muted-foreground"
              disabled={disabled}
              onClick={() => onChange({ ...poll, options: poll.options.slice(0, -1) })}
            >
              <X />
            </IconButton>
          )}
        </div>
      ))}
      {duplicates && (
        <p role="status" className="text-xs text-destructive">Give each option a different label.</p>
      )}
      {poll.options.length < 6 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-full text-muted-foreground"
          disabled={disabled}
          onClick={() => onChange({ ...poll, options: [...poll.options, ""] })}
        >
          <Plus aria-hidden="true" />
          Add option
        </Button>
      )}
      <div className="space-y-1 border-t border-border pt-2 text-sm">
        <label className="flex min-h-8 cursor-pointer items-center gap-2.5 px-1">
          <Checkbox
            checked={poll.anonymous}
            disabled={disabled}
            onCheckedChange={(anonymous) => onChange({ ...poll, anonymous })}
          />
          Anonymous voting
        </label>
      </div>
    </fieldset>
  );
}
