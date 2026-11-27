import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Search, Users, X } from "lucide-react";
import { useNavigate } from "react-router";
import { DisplayName } from "@/components/display-name";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, type SearchUser } from "@/lib/api";
import { cn } from "@/lib/utils";
import { dmApi, dmError, groupLimit } from "./dm-api";
import type { LocalDevice } from "./dm-crypto";
import { openConversation } from "./dm-send";
import { nameOf, PersonAvatar } from "./message-row";

const searchTerm = (query: string) => query.trim().replace(/^@/, "");

/** Adding people to an existing group: the dialog only picks, the caller adds. */
export type AddToGroup = {
  /** People already in the group, counted against the limit and hidden from results. */
  memberIds: string[];
  onSubmit: (users: SearchUser[]) => Promise<void>;
};

export function NewMessageDialog({
  open, onOpenChange, device, selfId, onOpened, onPick, addToGroup, title, description,
}: {
  onPick?: (user: SearchUser) => Promise<void> | void;
  addToGroup?: AddToGroup;
  title?: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  device: LocalDevice;
  selfId: string;
  onOpened: () => void;
}) {
  const navigate = useNavigate();
  const listId = useId();
  const [mode, setMode] = useState<"direct" | "group">("direct");
  const [picked, setPicked] = useState<SearchUser[]>([]);
  const [name, setName] = useState("");
  const grouping = !!addToGroup || (mode === "group" && !onPick);
  const taken = addToGroup?.memberIds ?? [selfId];
  const room = groupLimit - taken.length - picked.length;
  const heading = title ?? (addToGroup ? "Add people" : grouping ? "New group" : "New message");
  const blurb = description ?? (grouping
    ? `Pick up to ${groupLimit - taken.length} people. Groups hold ${groupLimit} including you.`
    : "Find someone by their name or @handle.");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ term: string; users: SearchUser[] }>();
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const term = searchTerm(query);
  const searchedTerm = results?.term;
  const searching = !!term && term !== searchedTerm;

  useEffect(() => {
    if (!open) return;
    const reset = setTimeout(() => {
      setQuery("");
      setResults(undefined);
      setError("");
      setActive(0);
      setMode("direct");
      setPicked([]);
      setName("");
    }, 0);
    return () => clearTimeout(reset);
  }, [open]);

  useEffect(() => {
    if (!open || !searching) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.searchUsers(term, undefined, controller.signal).then(({ users }) => {
        if (controller.signal.aborted) return;
        setResults({ term, users: users.filter((user) => user.id !== selfId && !taken.includes(user.id)).slice(0, 8) });
        setActive(0);
        setError("");
      }).catch(() => {
        if (!controller.signal.aborted) setResults({ term, users: [] });
      });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `taken` only narrows results; re-searching when it changes would flash the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, searching, term, selfId]);

  const shown = term ? results?.users ?? [] : [];

  function toggle(user: SearchUser) {
    setError("");
    if (picked.some(({ id }) => id === user.id)) setPicked((current) => current.filter(({ id }) => id !== user.id));
    else if (room > 0) {
      setPicked((current) => [...current, user]);
      setQuery("");
      setResults(undefined);
      input.current?.focus();
    } else setError(`Groups can have up to ${groupLimit} people.`);
  }

  async function submitGroup() {
    if (busy || !picked.length) return;
    setBusy("group");
    setError("");
    try {
      if (addToGroup) {
        await addToGroup.onSubmit(picked);
        onOpenChange(false);
      } else {
        const { id } = await dmApi.createGroup(picked.map(({ handle }) => handle), name.trim() || null, device);
        onOpened();
        onOpenChange(false);
        void navigate(`/messages/${id}`);
      }
    } catch (reason) {
      setError(dmError(reason));
    } finally {
      setBusy("");
    }
  }

  async function choose(user: SearchUser) {
    if (grouping) return toggle(user);
    if (busy) return;
    setBusy(user.handle);
    setError("");
    try {
      if (onPick) {
        await onPick(user);
        onOpenChange(false);
      } else {
        const id = await openConversation(user.handle, device);
        onOpened();
        onOpenChange(false);
        void navigate(`/messages/${id}`);
      }
    } catch (reason) {
      setError(dmError(reason));
    } finally {
      setBusy("");
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && shown.length) {
      event.preventDefault();
      setActive((active + 1) % shown.length);
    } else if (event.key === "ArrowUp" && shown.length) {
      event.preventDefault();
      setActive((active + shown.length - 1) % shown.length);
    } else if (event.key === "Enter" && shown[active] && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void choose(shown[active]);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-3 sm:max-w-md" initialFocus={input}>
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{blurb}</DialogDescription>
        </DialogHeader>
        {!onPick && !addToGroup && (
          <Button type="button" variant="ghost" size="sm" className="-my-1 w-fit" aria-pressed={grouping}
            onClick={() => { setMode(grouping ? "direct" : "group"); setPicked([]); setError(""); input.current?.focus(); }}>
            <Users aria-hidden="true" /> {grouping ? "Message one person instead" : "Start a group"}
          </Button>
        )}
        {grouping && !addToGroup && (
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} placeholder="Group name (optional)" aria-label="Group name" />
        )}
        {grouping && (
          <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
            {picked.map((user) => (
              <span key={user.id} className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pr-1 pl-1 text-xs font-medium">
                <PersonAvatar user={user} className="size-5" />
                <span className="max-w-32 truncate">{nameOf(user)}</span>
                <button type="button" aria-label={`Remove ${nameOf(user)}`} onClick={() => toggle(user)}
                  className="grid size-5 place-items-center rounded-full outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ring">
                  <X aria-hidden="true" className="size-3" />
                </button>
              </span>
            ))}
            <span className="ml-auto text-xs text-muted-foreground tabular-nums" aria-label={`${taken.length + picked.length} of ${groupLimit} people`}>
              {taken.length + picked.length}/{groupLimit}
            </span>
          </div>
        )}
        <label className="flex h-10 items-center gap-2 rounded-lg border border-input bg-background px-3 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
          <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={input}
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              if (!searchTerm(value)) setResults(undefined);
            }}
            onKeyDown={onKeyDown}
            placeholder={grouping && room <= 0 ? "Group is full" : "Search people"}
            aria-label="Recipient"
            role="combobox"
            aria-expanded={shown.length > 0}
            aria-controls={listId}
            aria-activedescendant={shown.length ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={40}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
          />
        </label>
        <div id={listId} role="listbox" aria-label="People" aria-busy={searching} className="-mx-1 max-h-72 min-h-24 overflow-y-auto overscroll-contain px-1">
          {shown.map((user, index) => (
            <div
              key={user.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={grouping ? picked.some(({ id }) => id === user.id) : index === active}
              onPointerMove={() => setActive(index)}
              onClick={() => void choose(user)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors",
                index === active && "bg-muted",
                busy === user.handle && "opacity-60",
              )}
            >
              <PersonAvatar user={user} className="size-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  <DisplayName user={user} name={nameOf(user)} />
                </p>
                <p className="truncate text-xs text-muted-foreground">@{user.handle}{user.bio ? ` · ${user.bio}` : ""}</p>
              </div>
            </div>
          ))}
          {term && searchedTerm ? shown.length === 0 && (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">No one found for “{searchedTerm}”.</p>
          ) : (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">Start typing a name or handle.</p>
          )}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {grouping && (
          <DialogFooter>
            <Button type="button" disabled={!picked.length || !!busy} onClick={() => void submitGroup()}>
              {addToGroup ? (picked.length ? `Add ${picked.length}` : "Add") : "Create group"}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
