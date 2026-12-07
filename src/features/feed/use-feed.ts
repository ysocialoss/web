import {
  useCallback,
  useEffect,
  startTransition,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { api, errorMessage, type GifSearchItem, type PollDraft, type Song, type VoiceDraft, type Post, type RepostAudience, type RepostContext } from "@/lib/api";
import {
  acknowledgePosts,
  getLocalPosts,
  publishOptimistically,
  subscribeToLocalPosts,
} from "./post-outbox";
import { hasTooManyBlankLines } from "./post-content";
import {
  cachedReposts,
  getActionRevision,
  mutatePost,
  isVoting,
  projectPost,
  rememberPosts,
  subscribeToActions,
} from "./optimistic-actions";
import { projectRepostContext } from "./repost-context";
import { applyLive } from "./live-insert";
import { useLiveUpdates } from "./use-live-updates";
import { readFollowingPosition, writeFollowingPosition } from "./following-position";
import { ApiError } from "@ysocialoss/shared";
import type { Session } from "@/lib/shared-types";

// Feed pages (home, or one topic's) survive navigation, so coming back from a post shows the same
// list instantly (and can restore the scroll position) while it revalidates.
const feedCache = new Map<
  string,
  {
    posts: Post[];
    repostedBy: Record<string, RepostContext>;
    nextCursor: string | null;
  }
>();

export function useFeed(
  session: Session | null,
  parentId?: string,
  autoLoad = true,
  onPublished?: () => void,
  /** Only posts and replies with this normalized topic. */
  topic?: string,
  search?: string,
  surface: "latest" | "following" = "latest",
) {
  const following = surface === "following" && parentId === undefined && !topic && !search;
  const viewerId =
    session?.authenticated && !session.needsOnboarding ? session.user.id : null;
  const cacheKey =
    parentId === undefined
      ? `${viewerId ?? "anonymous"}${topic ? `|topic:${topic}` : ""}${search ? `|search:${search}` : ""}${following ? "|following" : ""}`
      : null;
  const [cached] = useState(() =>
    cacheKey === null ? undefined : feedCache.get(cacheKey),
  );
  const [restore] = useState(() => (following ? readFollowingPosition(viewerId) : null));
  const seed =
    restore && cached && !cached.posts.some((post) => post.id === restore.id)
      ? undefined
      : cached;
  const restorePending = useRef(restore !== null);
  const [restoring, setRestoring] = useState(restore !== null);
  const [restoreReady, setRestoreReady] = useState(restore !== null && seed !== undefined);
  const [feedPosts, setFeedPosts] = useState<Post[]>(seed?.posts ?? []);
  // Which posts are here because someone reposted them (home feed only).
  const [repostedBy, setRepostedBy] = useState<Record<string, RepostContext>>(
    seed?.repostedBy ?? {},
  );
  const [draft, setDraft] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(
    seed?.nextCursor ?? null,
  );
  const [loading, setLoading] = useState(!seed);
  const [error, setError] = useState("");
  const [unread, setUnread] = useState(0);
  const [unreadMore, setUnreadMore] = useState(false);
  const catchUpHead = useRef(restore?.head ?? null);
  const pendingPage = useRef<Awaited<ReturnType<typeof api.posts>> | null>(
    null,
  );
  useSyncExternalStore(subscribeToActions, getActionRevision);
  const localPosts = useSyncExternalStore(subscribeToLocalPosts, getLocalPosts);
  const visibleLocalPosts = localPosts.filter(
    (entry) =>
      !search &&
      entry.post.author.id === viewerId &&
      (topic
        ? entry.post.topics.includes(topic)
        : entry.post.parentId === (parentId ?? null)),
  );
  const localIds = new Set(visibleLocalPosts.map((entry) => entry.post.id));
  const optimisticPostIds = visibleLocalPosts
    .filter((entry) => entry.status === "sending")
    .map((entry) => entry.post.id);
  const [enteringIds, setEnteringIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  useEffect(() => {
    if (!enteringIds.size) return;
    const timer = window.setTimeout(() => setEnteringIds(new Set()), 700);
    return () => window.clearTimeout(timer);
  }, [enteringIds]);
  const onboarded = !!session?.authenticated && !session.needsOnboarding;
  const readOnly = onboarded && (session.pendingApproval || !!session.ban);
  const canPost = onboarded && !readOnly;
  const load = useCallback(
    async (cursor?: string, signal?: AbortSignal, revalidate = false) => {
      const startedAt = getActionRevision();
      try {
        const page = parentId
          ? await api.replies(parentId, cursor, signal)
          : following
            ? await api.following(cursor, signal)
            : await api.posts(cursor, signal, topic, search);
        if (signal?.aborted) return;
        rememberPosts(page.posts, viewerId, startedAt);
        // The page is authoritative for the posts it holds, including their order:
        // a repost can lift an older post back to the top.
        const pageIds = new Set(page.posts.map((post) => post.id));
        const defer = cursor && !revalidate ? startTransition : (update: () => void) => update();
        defer(() => {
          setRepostedBy((current) =>
            revalidate || cursor
              ? {
                  ...Object.fromEntries(
                    Object.entries(current).filter(([id]) => !pageIds.has(id)),
                  ),
                  ...page.repostedBy,
                }
              : page.repostedBy,
          );
          setFeedPosts((current) =>
            revalidate
              ? [
                  ...page.posts,
                  ...current.filter((existing) => !pageIds.has(existing.id)),
                ]
              : cursor
                ? [
                    ...current,
                    ...page.posts.filter(
                      (post) =>
                        !current.some((existing) => existing.id === post.id),
                    ),
                  ]
                : page.posts,
          );
          if (!revalidate) setNextCursor(page.nextCursor);
          setError("");
        });
        acknowledgePosts(page.posts);
      } catch (error) {
        if (!signal?.aborted) setError(errorMessage(error));
      } finally {
        if (!signal?.aborted)
          (cursor && !revalidate ? startTransition : (update: () => void) => update())(
            () => setLoading(false),
          );
      }
    },
    [parentId, viewerId, topic, search, following],
  );
  useEffect(() => {
    if (cacheKey === null) return;
    feedCache.set(cacheKey, { posts: feedPosts, repostedBy, nextCursor });
  }, [cacheKey, feedPosts, repostedBy, nextCursor]);
  useEffect(() => {
    if (!autoLoad) return;
    const controller = new AbortController();
    if (restorePending.current && restore) {
      if (!seed) {
        void (async () => {
          const startedAt = getActionRevision();
          try {
            const page = await api.following(undefined, controller.signal, restore.id);
            if (controller.signal.aborted) return;
            rememberPosts(page.posts, viewerId, startedAt);
            setFeedPosts(page.posts);
            setRepostedBy(page.repostedBy);
            setNextCursor(page.nextCursor);
            acknowledgePosts(page.posts);
            setError("");
            setRestoreReady(true);
          } catch (cause) {
            if (controller.signal.aborted) return;
            if (cause instanceof ApiError && cause.status === 404) {
              writeFollowingPosition(viewerId, null);
              restorePending.current = false;
              setRestoring(false);
              await load(undefined, controller.signal, false);
              return;
            }
            restorePending.current = false;
            setRestoring(false);
            setError(errorMessage(cause));
          } finally {
            if (!controller.signal.aborted) setLoading(false);
          }
        })();
      }
    } else {
      void load(undefined, controller.signal, !!seed);
    }
    return () => controller.abort();
  }, [load, session, autoLoad, seed, restore, viewerId]);
  async function refreshLive(signal: AbortSignal) {
    const startedAt = getActionRevision();
    const page = following
      ? await api.following(undefined, signal)
      : await api.posts(undefined, signal, topic);
    if (signal.aborted) return;
    const known = new Set([...localIds, ...feedPosts.map((post) => post.id)]);
    // A deletion can backfill the end of the first page with older posts.
    // Live insertion only adds the entries ahead of the existing feed.
    const firstKnown = page.posts.findIndex((post) => known.has(post.id));
    const fresh =
      firstKnown === -1 ? page.posts : page.posts.slice(0, firstKnown);
    const withReply = new Map(
      page.posts.flatMap((post) =>
        post.selfReply && !localIds.has(post.id)
          ? [[post.id, post.selfReply] as const]
          : [],
      ),
    );
    const gained = feedPosts.filter(
      (post) => !post.selfReply && withReply.has(post.id),
    );
    const acknowledged = page.posts.filter((post) =>
      optimisticPostIds.includes(post.id),
    );
    if (!fresh.length && !gained.length && !acknowledged.length) return;
    const contiguous =
      known.size === 0 || !page.nextCursor || firstKnown !== -1;
    const head = catchUpHead.current;
    const newerThanHead = (list: Post[]) => {
      const index = head ? list.findIndex((post) => post.id === head) : -1;
      return index === -1 ? list.length : index;
    };
    rememberPosts(page.posts, viewerId, startedAt);
    await applyLive(
      signal,
      (atTop) => {
        if (acknowledged.length) {
          setFeedPosts((current) => {
            const existingIds = new Set(current.map((post) => post.id));
            return [
              ...acknowledged.filter((post) => !existingIds.has(post.id)),
              ...current,
            ];
          });
          acknowledgePosts(acknowledged);
        }
        if (gained.length)
          setFeedPosts((current) =>
            current.map((post) =>
              !post.selfReply && withReply.has(post.id)
                ? { ...post, selfReply: withReply.get(post.id) }
                : post,
            ),
          );
        if (!fresh.length) return;
        if (contiguous) {
          const freshIds = new Set(fresh.map((post) => post.id));
          setFeedPosts((current) => [
            ...fresh.filter(
              (post) => !current.some((existing) => existing.id === post.id),
            ),
            ...current,
          ]);
          setRepostedBy((current) => ({
            ...current,
            ...Object.fromEntries(
              Object.entries(page.repostedBy).filter(([id]) =>
                freshIds.has(id),
              ),
            ),
          }));
          if (atTop)
            setEnteringIds((current) => new Set([...current, ...freshIds]));
          else setUnread((current) => current + newerThanHead(fresh));
          acknowledgePosts(fresh);
        } else if (atTop) {
          setFeedPosts(page.posts);
          setRepostedBy(page.repostedBy);
          setNextCursor(page.nextCursor);
          acknowledgePosts(page.posts);
        } else {
          pendingPage.current = page;
          const known = head ? page.posts.some((post) => post.id === head) : false;
          setUnread((current) => Math.max(current, newerThanHead(page.posts)));
          setUnreadMore(!known);
        }
      },
      { followTop: true },
    );
  }
  const catchUp = useEffectEvent((signal: AbortSignal) => refreshLive(signal));
  useEffect(() => {
    if (!restoreReady) return;
    const controller = new AbortController();
    catchUp(controller.signal)
      .then(() => {
        if (!controller.signal.aborted) catchUpHead.current = null;
      })
      .catch(() => {});
    return () => controller.abort();
  }, [restoreReady]);
  useLiveUpdates({
    enabled: autoLoad && parentId === undefined && !search,
    scope: `${viewerId ?? "anonymous"}|${topic ?? ""}${following ? "|following" : ""}`,
    relevant: (live) =>
      ((topic
        ? live.topics.includes(topic)
        : live.parentId === null || live.reposted) &&
      (!localIds.has(live.id) || optimisticPostIds.includes(live.id)) &&
      !feedPosts.some((post) => post.id === live.id)) ||
      // The author's first reply lands under a post that is already listed.
      (live.parentId !== null &&
        feedPosts.some(
          (post) => post.id === live.parentId && !post.selfReply,
        )),
    refresh: refreshLive,
  });
  function revealNew() {
    const page = pendingPage.current;
    pendingPage.current = null;
    if (page) {
      setFeedPosts(page.posts);
      setRepostedBy(page.repostedBy);
      setNextCursor(page.nextCursor);
    }
    setUnread(0);
    setUnreadMore(false);
  }
  const finishRestore = useCallback(() => {
    restorePending.current = false;
    setRestoring(false);
  }, []);
  function publishPost(
    text: string = draft,
    gif: GifSearchItem | null = null,
    poll?: PollDraft,
    voice?: VoiceDraft,
    imageIds: string[] = [],
    onSaved?: () => void,
    song: Song | null = null,
  ) {
    const content = text.trim();
    if (
      !session?.authenticated ||
      session.needsOnboarding ||
      session.pendingApproval ||
      session.ban ||
      (!content && !gif && !poll && !voice && !song && !imageIds.length) ||
      Array.from(content).length > 2000 ||
      hasTooManyBlankLines(content)
    )
      return;
    const sending = publishOptimistically({
      content,
      gif,
      song,
      poll,
      voice,
      imageIds,
      author: session.user,
      parentId: parentId ?? null,
      onConfirmed: () => {
        onPublished?.();
        onSaved?.();
      },
    });
    setDraft("");
    return sending;
  }
  /** Quote a post: a new top-level post embedding it, whatever feed this is. */
  function publishQuote(
    quoted: Post,
    text: string,
    gif: GifSearchItem | null = null,
    poll?: PollDraft,
    onConfirmed?: (post: Post) => void,
    voice?: VoiceDraft,
    imageIds: string[] = [],
    song: Song | null = null,
  ) {
    const content = text.trim();
    if (
      !session?.authenticated ||
      session.needsOnboarding ||
      session.pendingApproval ||
      session.ban ||
      (!content && !gif && !poll && !voice && !song && !imageIds.length) ||
      Array.from(content).length > 2000 ||
      hasTooManyBlankLines(content)
    )
      return;
    return publishOptimistically({
      content,
      gif,
      song,
      poll,
      voice,
      imageIds,
      author: session.user,
      parentId: null,
      quoting: quoted,
      onConfirmed,
    });
  }
  return {
    feedPosts: [
      ...visibleLocalPosts.map((entry) => {
        const ancestors = feedPosts.find(
          (post) => post.id === entry.post.id,
        )?.ancestors;
        return ancestors ? { ...entry.post, ancestors } : entry.post;
      }),
      ...feedPosts.filter((post) => !localIds.has(post.id)),
    ]
      .map((post) => projectPost(post, viewerId))
      .filter((post) => post !== null)
      .filter((post) => !topic || post.topics.includes(topic)),
    resolvePost: (post: Post) => projectPost(post, viewerId),
    /**
     * The "X reposted" label for a post in this list. Pass `base` and turn
     * `synthesize` off for lists that bring their own context, such as a profile.
     */
    repostContext: (
      post: Post,
      base: RepostContext | undefined = repostedBy[post.id],
      // Only the home feed lists reposts; topic and reply lists never do.
      synthesize = !topic && !search && parentId === undefined,
    ) =>
      projectRepostContext(
        post,
        base,
        session?.authenticated && !session.needsOnboarding
          ? session.user
          : null,
        synthesize,
      ),
    publishQuote,
    viewerReposts: viewerId ? cachedReposts(viewerId) : [],
    optimisticPostIds,
    enteringIds,
    draft,
    setDraft,
    publishPost,
    loading,
    sessionLoading: session === null,
    authenticated: !!session?.authenticated,
    error,
    canPost,
    readOnly,
    pending: optimisticPostIds,
    unread,
    unreadMore,
    seenHead: () => (pendingPage.current ? feedPosts[0] : feedPosts[unread])?.id ?? null,
    revealNew,
    restoreTarget: restoring && !loading ? restore : null,
    restoring,
    finishRestore,
    refresh: () => {
      pendingPage.current = null;
      setUnread(0);
      setUnreadMore(false);
      return load();
    },
    loadMore: nextCursor
      ? () => {
          setLoading(true);
          return load(nextCursor);
        }
      : null,
    retry: () => {
      setLoading(true);
      return load();
    },
    toggleLike: (post: Post) =>
      canPost && viewerId
        ? mutatePost(post, viewerId, { kind: "like", value: !post.liked })
        : false,
    toggleSave: (post: Post) =>
      canPost && viewerId
        ? mutatePost(post, viewerId, { kind: "save", value: !post.saved })
        : false,
    togglePin: (post: Post) =>
      canPost && viewerId && post.author.id === viewerId && !post.parentId
        ? mutatePost(post, viewerId, { kind: "pin", value: !post.pinned })
        : false,
    /** Repost with an audience, or undo the repost with `null`. */
    setRepost: (post: Post, audience: RepostAudience | null) =>
      canPost && viewerId
        ? mutatePost(post, viewerId, {
            kind: "repost",
            value: audience !== null,
            audience: audience ?? "public",
          })
        : false,
    isVoting: (post: Post) => !!viewerId && isVoting(post.id, viewerId),
    vote: (post: Post, optionIndex: number) =>
      canPost && viewerId
        ? mutatePost(post, viewerId, { kind: "vote", optionIndex })
        : false,
    editPost: (post: Post, content: string) => {
      const trimmed = content.trim();
      return canPost && viewerId &&
        (trimmed || post.gif || post.song || post.poll || post.voice || post.imageIds.length) &&
        Array.from(trimmed).length <= 2000 &&
        !hasTooManyBlankLines(trimmed)
        ? mutatePost(post, viewerId, {
            kind: "edit",
            content: trimmed,
            editedAt: new Date().toISOString(),
          })
        : false;
    },
    deletePost: (post: Post) =>
      canPost && viewerId ? mutatePost(post, viewerId, { kind: "delete" }) : false,
    viewerId,
  };
}
export type FeedState = ReturnType<typeof useFeed>;
