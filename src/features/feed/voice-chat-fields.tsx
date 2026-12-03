import { useEffect, useId, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { AudioLines, Globe, Search, TriangleAlert, UserRoundCheck, Users, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { JellyRadio } from "@/components/ui/jelly-radio";
import { api, type VoiceChatAudience } from "@/lib/api";
import { cn } from "@/lib/utils";

export type VoiceChatPerson = { id: string; handle: string; displayName: string; avatarUrl: string | null };
export type VoiceChatDraft = { audience: VoiceChatAudience; invitees: VoiceChatPerson[] };

export const voiceChatDraftReady = (draft: VoiceChatDraft) =>
  draft.audience !== "people" || draft.invitees.length > 0;

const INVITE_LIMIT = 50;
const spring = { type: "spring", stiffness: 390, damping: 34 } as const;
const nameOf = (person: VoiceChatPerson) => person.displayName.trim() || person.handle;
const hints: Record<VoiceChatAudience, string> = {
  people: "Only the people you invite can see this post and join.",
  friends: "Only people you follow who follow you back can see this post and join.",
  public: "",
};

function PersonAvatar({ person, className }: { person: VoiceChatPerson; className?: string }) {
  return (
    <Avatar userId={person.id} hatless className={cn("@container", className)}>
      {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className="text-[length:38cqw]! leading-none">{nameOf(person).slice(0, 2)}</AvatarFallback>
    </Avatar>
  );
}

export function VoiceChatFields({
  value,
  onChange,
  onRemove,
  title,
  onTitleChange,
  maxTitleLength,
  canOpen,
  viewerId,
  disabled,
}: {
  value: VoiceChatDraft;
  onChange: (value: VoiceChatDraft) => void;
  onRemove: () => void;
  title: string;
  onTitleChange: (title: string) => void;
  maxTitleLength: number;
  canOpen: boolean;
  viewerId: string | null;
  disabled: boolean;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ term: string; people: VoiceChatPerson[] }>({ term: "", people: [] });
  const [active, setActive] = useState(0);
  const term = query.trim().replace(/^@/, "");
  const results = value.audience === "people" && term && found.term === term ? found.people : [];
  const chosen = new Set(value.invitees.map((person) => person.id));
  const full = value.invitees.length >= INVITE_LIMIT;

  useEffect(() => {
    if (value.audience !== "people" || !term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api.searchUsers(term, undefined, controller.signal).then(
        ({ users }) => {
          setFound({ term, people: users.filter((user) => user.id !== viewerId).slice(0, 6) });
          setActive(0);
        },
        () => undefined,
      );
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, value.audience, viewerId]);

  function toggle(person: VoiceChatPerson) {
    onChange({
      ...value,
      invitees: chosen.has(person.id)
        ? value.invitees.filter(({ id }) => id !== person.id)
        : full ? value.invitees : [...value.invitees, person],
    });
    setQuery("");
  }

  return (
    <fieldset
      disabled={disabled}
      data-voice-chat-fields=""
      className="min-w-0 w-full space-y-3 py-2 pr-2 text-sm animate-in fade-in-0 duration-300"
    >
      <legend className="sr-only">Voice chat</legend>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-base font-semibold">
          <AudioLines className="size-4 text-muted-foreground" aria-hidden="true" />
          Voice chat
        </div>
        <IconButton
          label="Close voice chat"
          type="button"
          size="icon-sm"
          className="rounded-full text-muted-foreground"
          disabled={disabled}
          onClick={onRemove}
        >
          <X />
        </IconButton>
      </div>
      <input
        value={title}
        onChange={(event) => onTitleChange(event.currentTarget.value.replace(/\s+/g, " "))}
        placeholder="Title"
        aria-label="Title"
        maxLength={maxTitleLength}
        autoFocus
        autoComplete="off"
        className="block w-full min-w-0 bg-transparent text-lg outline-none placeholder:text-muted-foreground"
      />
      <JellyRadio
        ariaLabel="Who can join"
        value={value.audience}
        disabled={disabled}
        fill
        size="md"
        chipColor="var(--background)"
        swell={0.05}
        barge={2}
        shrink={0.02}
        onChange={(audience) => onChange({ ...value, audience: audience as VoiceChatAudience })}
        className="-mx-[var(--jr-pad-x)] w-[calc(100%+2*var(--jr-pad-x))]"
        items={[
          {
            value: "people",
            label: (
              <>
                <span className="sm:hidden">People</span>
                <span className="hidden sm:inline">Specific people</span>
              </>
            ),
            icon: <Users className="size-3.5" aria-hidden="true" />,
          },
          { value: "friends", label: "Friends", icon: <UserRoundCheck className="size-3.5" aria-hidden="true" /> },
          { value: "public", label: "Everyone", icon: <Globe className="size-3.5" aria-hidden="true" /> },
        ]}
      />
      <AnimatePresence mode="popLayout" initial={false}>
        {value.audience === "public" ? (
          <m.p
            key="public"
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={spring}
            className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-50/95 px-3 py-2.5 text-xs leading-snug text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/90 dark:text-amber-50"
          >
            <TriangleAlert aria-hidden="true" className="mt-px size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <span className="font-semibold">Anyone can listen in.</span>{" "}
              <span className="text-amber-900/80 dark:text-amber-100/80">
                Everyone on ysocial, including strangers, can see this post, join and hear you.
              </span>
            </span>
          </m.p>
        ) : (
          <m.p
            key={value.audience}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={spring}
            className="text-xs text-muted-foreground"
          >
            {hints[value.audience]}
          </m.p>
        )}
      </AnimatePresence>
      {value.audience === "people" && (
        <div className="space-y-2">
          {value.invitees.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
              {value.invitees.map((person) => (
                <span
                  key={person.id}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pr-1 pl-1 text-xs font-medium animate-in fade-in-0 zoom-in-95 duration-200"
                >
                  <PersonAvatar person={person} className="size-5" />
                  <span className="max-w-32 truncate">{nameOf(person)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${nameOf(person)}`}
                    onClick={() => toggle(person)}
                    className="grid size-5 place-items-center rounded-full outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X aria-hidden="true" className="size-3" />
                  </button>
                </span>
              ))}
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                {value.invitees.length}/{INVITE_LIMIT}
              </span>
            </div>
          )}
          <label className="flex h-10 items-center gap-2 rounded-lg border border-input bg-background px-3 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (!results.length) return;
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  setActive((index) => (index + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  toggle(results[active] ?? results[0]);
                }
              }}
              placeholder={full ? "Invite limit reached" : "Invite people"}
              disabled={disabled || full}
              aria-label="Invite people"
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={listId}
              aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
              aria-autocomplete="list"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={40}
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
            />
          </label>
          {results.length > 0 && (
            <div id={listId} role="listbox" aria-label="People" aria-multiselectable="true" className="-mx-1 space-y-0.5 px-1">
              {results.map((person, index) => (
                <div
                  key={person.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={chosen.has(person.id)}
                  onPointerMove={() => setActive(index)}
                  onClick={() => toggle(person)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors",
                    index === active && "bg-muted",
                  )}
                >
                  <PersonAvatar person={person} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{nameOf(person)}</p>
                    <p className="truncate text-xs text-muted-foreground">@{person.handle}</p>
                  </div>
                  {chosen.has(person.id) && <span className="text-xs text-muted-foreground">Invited</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end">
        <Button type="submit" className="rounded-full" disabled={!canOpen}>
          Open VC
        </Button>
      </div>
    </fieldset>
  );
}
