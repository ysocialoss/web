import { useMemo, useState, type ReactElement, type ReactNode } from "react";
import { Ban, Bell, BellOff, CheckCheck, Mail, Plus, ShieldCheck, Volume2, X } from "lucide-react";
import { NavLink } from "react-router";
import { DisplayName } from "@/components/display-name";
import { IconButton, IconLink } from "@/components/ui/icon-button";
import { JellyRadio } from "@/components/ui/jelly-radio";
import { cn } from "@/lib/utils";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { dmApi, dmError, requestLimit, type Conversation } from "./dm-api";
import type { LocalDevice } from "./dm-crypto";
import { countLabel, useDmUnread } from "./dm-unread";
import { nameOf, PersonAvatar } from "./message-row";
import { ConversationListSkeleton } from "./messages-loading";
import { GroupAvatar, groupTitle } from "./group-avatar";
import { ChatActionsDrawer, useLongPress } from "./chat-actions-drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { useVoiceChatSelector } from "@/lib/voice-chat";
import { useChatCalls } from "./dm-calls";
import { BadgeCycle, RingingPhone } from "./call-badge";
import { setVoiceChatListDock } from "@/lib/voice-chat-ui";
import { UserStatusBadge } from "@/components/status-badge";

type Filter = "all" | "requests" | "unread";

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

function shortTime(iso: string) {
  const date = new Date(iso);
  const age = Date.now() - date.getTime();
  if (new Date().toDateString() === date.toDateString()) return timeFormat.format(date);
  return age < 6 * 86_400_000 ? dayFormat.format(date) : dateFormat.format(date);
}

const incoming = (conversation: Conversation, userId: string) =>
  conversation.inviteStatus === "pending" && conversation.invitedBy !== userId;
const blockedByMe = (conversation: Conversation, userId: string) =>
  conversation.inviteStatus === "declined" && conversation.invitedBy !== userId;
// Requests and group invites wait under Requests, so Unread only counts chats you're in.
const unreadChat = (conversation: Conversation, userId: string) =>
  conversation.unread > 0 && !blockedByMe(conversation, userId) && !incoming(conversation, userId);

function RowMenu({ enabled, muted, onToggle, children }: { enabled: boolean; muted: boolean; onToggle: () => void; children: ReactNode }) {
  if (!enabled) return <div className="group relative">{children}</div>;
  return (
    <ContextMenu>
      <ContextMenuTrigger render={<div className="group relative" />}>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={onToggle}>
          {muted ? <Bell aria-hidden="true" /> : <BellOff aria-hidden="true" />}
          {muted ? "Unmute conversation" : "Mute conversation"}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function ConversationList({
  conversations, error, userId, device, typing, pendingDevices, onNew, onClose, onChange, renderCloseConfirmation,
}: {
  device: LocalDevice;
  /** Refreshes the inbox after a change made from the long-press drawer. */
  onChange: () => void;
  /** Wraps a close/leave button so its confirmation stacks on the long-press drawer. */
  renderCloseConfirmation: (trigger: ReactElement, id: string) => ReactElement;
  conversations: Conversation[] | undefined;
  error: string;
  userId: string;
  typing: ReadonlySet<string>;
  pendingDevices: number;
  onNew: () => void;
  onClose: (conversation: Conversation) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const calls = useChatCalls();
  const joined = useVoiceChatSelector((session) =>
    session.dmId !== null && (session.status === "live" || session.status === "connecting" || session.status === "reconnecting") ? session.dmId : null,
  );
  // On phones, long-pressing a chat opens the same actions as its ⋯ menu.
  const mobile = useIsMobile();
  const [pressed, setPressed] = useState<Conversation | null>(null);
  const titleOf = (conversation: Conversation) => conversation.kind === "group" || !conversation.peer
    ? groupTitle(conversation.name, conversation.members, userId)
    : nameOf(conversation.peer);
  const [pressedTitle, setPressedTitle] = useState("");
  const longPress = useLongPress<Conversation>((conversation) => {
    setPressed(conversation);
    setPressedTitle(titleOf(conversation));
  }, mobile);
  // Leaving or closing removes the chat from the list; that closes the whole drawer stack for good.
  if (pressed && conversations && !conversations.some(({ id }) => id === pressed.id)) setPressed(null);
  const counts = useMemo(() => {
    const list = conversations ?? [];
    return {
      requests: list.filter((conversation) => incoming(conversation, userId)).length,
      unread: list.filter((conversation) => unreadChat(conversation, userId)).length,
      requestUnread: list.reduce((sum, conversation) => incoming(conversation, userId) ? sum + conversation.unread : sum, 0),
    };
  }, [conversations, userId]);
  // The badge can also count messages that are no longer in any listed chat, such as ones sent before a
  // chat reset or in a hidden chat, so offer "mark all read" whenever it counts more than requests do.
  const { unread: badgeUnread, refresh: refreshUnread } = useDmUnread();
  const canReadAll = counts.unread > 0 || badgeUnread > counts.requestUnread;
  const [readingAll, setReadingAll] = useState(false);
  const [readAllError, setReadAllError] = useState("");
  const readAll = async () => {
    setReadingAll(true);
    setReadAllError("");
    try {
      await dmApi.readAll(device);
    } catch (cause) {
      setReadAllError(dmError(cause));
    } finally {
      setReadingAll(false);
      refreshUnread();
      onChange();
    }
  };
  const shown = useMemo(() => (conversations ?? []).filter((conversation) => {
    if (filter === "requests") return incoming(conversation, userId) || blockedByMe(conversation, userId);
    if (filter === "unread") return unreadChat(conversation, userId);
    return !incoming(conversation, userId) && !blockedByMe(conversation, userId);
  }), [conversations, filter, userId]);

  const pills: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "All", count: 0 },
    { key: "requests", label: "Requests", count: counts.requests },
    { key: "unread", label: "Unread", count: counts.unread },
  ];

  return (
    <>
      <header className="space-y-3 border-b border-border px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-semibold">Messages</h1>
          <div className="-mr-1.5 flex items-center gap-0.5">
            <span className="relative">
              <IconLink label="Chat devices" to="/messages/devices" className="text-muted-foreground hover:text-foreground">
                <ShieldCheck aria-hidden="true" />
              </IconLink>
              {pendingDevices > 0 && (
                <span aria-label={`${pendingDevices} pending device requests`} className="pointer-events-none absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.65rem] leading-none font-semibold text-primary-foreground">
                  {pendingDevices}
                </span>
              )}
            </span>
            {canReadAll && (
              <IconButton label="Mark all as read" onClick={() => void readAll()} disabled={readingAll} className="text-muted-foreground hover:text-foreground">
                <CheckCheck aria-hidden="true" />
              </IconButton>
            )}
            <IconButton label="New message" onClick={onNew}>
              <Plus aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        <JellyRadio
          ariaLabel="Filter conversations"
          value={filter}
          onChange={(value) => setFilter(value as Filter)}
          className="-mx-2 -my-1"
          items={pills.map(({ key, label, count }) => ({
            value: key,
            label: (
              <span className="inline-flex items-center gap-1">
                {label}
                {count > 0 && (
                  <span className={cn(
                    "-mr-1 ml-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.65rem] leading-none font-semibold",
                    filter === key ? "bg-background/25 text-background" : "bg-primary text-primary-foreground",
                  )}>
                    {countLabel(count)}
                  </span>
                )}
              </span>
            ),
          }))}
        />
      </header>
      <nav aria-label="Conversations" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-2">
        {error && <p role="alert" className="px-2 py-2 text-sm text-destructive">{error}</p>}
        {readAllError && <p role="alert" className="px-2 py-2 text-sm text-destructive">{readAllError}</p>}
        {!conversations && !error && <ConversationListSkeleton />}
        {conversations && shown.length === 0 && !error && (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
            <Mail aria-hidden="true" className="size-6" />
            <p>
              {filter === "requests" ? "No message requests." : filter === "unread" ? "You’re all caught up." : "No conversations yet."}
            </p>
          </div>
        )}
        {shown.map((conversation) => {
          const { id, peer, unread, lastMessageAt, inviteStatus } = conversation;
          const group = conversation.kind === "group" || !peer;
          const isTyping = typing.has(id);
          const asked = inviteStatus === "pending" && conversation.invitedBy === userId;
          const request = incoming(conversation, userId);
          const blocked = blockedByMe(conversation, userId);
          const preview = isTyping ? "typing…"
            : blocked ? "Blocked"
            : request ? group ? "Group invite" : "Message request"
            : asked ? `Request · ${conversation.requestSent}/${requestLimit} sent`
            : inviteStatus === "declined" ? "Request declined"
            : group ? `${conversation.members.length} people`
            : `@${peer.handle}`;
          return (
            <RowMenu key={id} enabled={!mobile} muted={conversation.muted} onToggle={() => void dmApi.mute(id, !conversation.muted).then(onChange).catch(() => undefined)}>
              <NavLink
                to={`/messages/${id}`}
                {...longPress(conversation)}
                className="group/row flex items-center gap-3 rounded-lg px-2.5 py-2 pr-3 outline-none transition-colors select-none [-webkit-touch-callout:none] hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-muted"
              >
                {group ? <GroupAvatar members={conversation.members} selfId={userId} className="size-10" /> : (
                  <span className="relative flex shrink-0">
                    <PersonAvatar user={peer} className="size-10" />
                    <UserStatusBadge userId={peer.id} className="transition-colors group-hover/row:bg-muted group-aria-[current=page]/row:bg-muted" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm", unread > 0 ? "font-semibold" : "font-medium")}>
                    {group ? groupTitle(conversation.name, conversation.members, userId) : <DisplayName user={peer} name={nameOf(peer)} />}
                    {conversation.muted && <BellOff aria-label="Muted" className="ml-1.5 inline size-3 align-[-1px] text-muted-foreground" />}
                  </span>
                  <span className={cn("flex items-center gap-1 truncate text-xs", unread > 0 || isTyping ? "text-foreground" : "text-muted-foreground", isTyping && "italic")}>
                    {blocked && <Ban aria-hidden="true" className="size-3 shrink-0" />}
                    <span className="truncate">{preview}</span>
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {lastMessageAt && <time dateTime={lastMessageAt} className="text-[0.65rem] text-muted-foreground group-hover:invisible group-focus-within:invisible">{shortTime(lastMessageAt)}</time>}
                  {(() => {
                    const own = calls.find((call) => call.conversationId === id);
                    const inCall = own !== undefined;
                    const ringing = own?.myRingUntil != null && joined !== id;
                    const indicator = ringing ? (
                      <span
                        role="img"
                        aria-label="Incoming call"
                        data-dm-call-indicator="ringing"
                        className="grid size-5 place-items-center rounded-full bg-muted text-green-500"
                      >
                        <RingingPhone className="size-3" />
                      </span>
                    ) : inCall ? (
                      <span
                        role="img"
                        aria-label={joined === id ? "You are in the call" : "Call in progress"}
                        data-dm-call-indicator={joined === id ? "joined" : "live"}
                        className={cn("grid size-5 place-items-center rounded-full", joined === id ? "bg-green-600 text-black" : "bg-muted text-muted-foreground")}
                      >
                        <Volume2 aria-hidden="true" className="size-3" />
                      </span>
                    ) : null;
                    const counter = unread > 0 ? (
                      <span aria-label={`${unread} unread`} className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[0.7rem] leading-none font-semibold text-primary-foreground">
                        {countLabel(unread)}
                      </span>
                    ) : null;
                    return indicator && counter ? <BadgeCycle first={counter} second={indicator} /> : (indicator ?? counter);
                  })()}
                </span>
              </NavLink>
              <div className="absolute top-1.5 right-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:hidden">
                <IconButton label={group ? "Leave group" : "Close conversation"} size="icon-xs" onClick={() => onClose(conversation)}>
                  <X aria-hidden="true" />
                </IconButton>
              </div>
            </RowMenu>
          );
        })}
      </nav>
      <div ref={setVoiceChatListDock} className="shrink-0 px-3 pb-3 empty:hidden" />
      <ChatActionsDrawer
        conversation={pressed}
        title={pressedTitle}
        device={device}
        onChange={onChange}
        onOpenChange={(open) => { if (!open) setPressed(null); }}
        renderCloseConfirmation={renderCloseConfirmation}
      />
    </>
  );
}
