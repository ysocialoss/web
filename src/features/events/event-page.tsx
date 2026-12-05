import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, Heart, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { usePageTitle } from "@/hooks/use-page-title";
import { ApiError } from "@ysocialoss/shared";
import { EntryDialog } from "./entry-dialog";
import { hasDraft } from "./entry-draft";
import { EventArt } from "./event-art";
import { EventHero } from "./event-hero";
import { EventInfo, infoTabIds, type InfoTab } from "./event-info";
import { useClock } from "./event-time";
import { eventErrorMessage, eventsApi, type EventDetail, type VoteSummary } from "./events-api";
import { Gallery } from "./gallery";
import { OwnEntries } from "./own-entries";
import { Results } from "./results";
import { ShareButton } from "./share-button";
import { StageStepper } from "./stage-stepper";

type Load = { state: "loading" } | { state: "missing" } | { state: "failed"; message: string } | { state: "ready"; detail: EventDetail };

export function EventPage({ slug, tab }: { slug: string; tab: string | undefined }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    eventsApi.detail(slug, controller.signal).then(
      (detail) => {
        if (!controller.signal.aborted) setLoad({ state: "ready", detail });
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof ApiError && reason.status === 404) setLoad({ state: "missing" });
        else setLoad((current) => (current.state === "ready" ? current : { state: "failed", message: eventErrorMessage(reason) }));
      },
    );
    return () => controller.abort();
  }, [slug, attempt]);

  if (load.state === "loading") return <p className="mx-auto max-w-3xl text-base text-muted-foreground" role="status">Loading event...</p>;
  if (load.state === "missing")
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 py-20 text-center">
        <h1 className="font-heading text-4xl font-semibold">Event not found</h1>
        <p className="text-lg text-foreground/75">This event does not exist or is not public.</p>
        <Link to="/events" className={buttonVariants({ variant: "outline", size: "lg" })}>All events</Link>
      </div>
    );
  if (load.state === "failed")
    return (
      <div role="alert" className="mx-auto flex max-w-3xl flex-col items-center gap-3 py-20 text-center text-base text-destructive">
        {load.message}
        <Button type="button" variant="outline" onClick={reload}>Try again</Button>
      </div>
    );
  return <EventView key={load.detail.event.id} detail={load.detail} tab={tab} reload={reload} />;
}

function EventView({ detail, tab, reload }: { detail: EventDetail; tab: string | undefined; reload: () => void }) {
  const { event, viewer } = detail;
  usePageTitle(event.title);
  const navigate = useNavigate();
  const now = useClock(detail.now);
  const [votes, setVotes] = useState<VoteSummary | null>(null);
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [draft, setDraft] = useState(() => hasDraft(event.slug, "new"));
  const active: InfoTab = (infoTabIds.includes(tab ?? "") ? tab : "about") as InfoTab;
  const stage = detail.stages.find((item) => item.id === detail.currentStageId) ?? null;
  const next = detail.stages.find((item) => item.id === detail.nextStageId) ?? null;
  const open = event.visibility === "published";
  const kind = stage?.kind ?? null;
  const own = viewer.submissions.filter((entry) => entry.status !== "withdrawn");
  const canSubmit = open && kind === "submission" && viewer.signedIn;
  const canAdd = canSubmit && own.length < event.settings.maxSubmissionsPerUser;
  const remainingVotes = votes ? votes.votesRemaining : viewer.votesRemaining;
  const live: EventDetail = { ...detail, viewer: { ...viewer, votesRemaining: remainingVotes } };
  const editingEntry = editing?.id ? (viewer.submissions.find((entry) => entry.id === editing.id) ?? null) : null;

  function closeDialog() {
    setEditing(null);
    setDraft(hasDraft(event.slug, "new"));
  }

  let action = null;
  if (kind === "submission" && !viewer.signedIn)
    action = <p className="inline-flex h-14 items-center rounded-full bg-foreground/[0.07] px-6 text-base font-medium">Sign in to send in an entry</p>;
  else if (canAdd)
    action = (
      <Button
        type="button"
        size="lg"
        className="h-14 rounded-full px-9 text-lg pointer-coarse:h-14"
        onClick={() => setEditing({ id: null })}
      >
        <PenLine aria-hidden="true" />
        {draft ? "Continue your entry" : "Enter the contest"}
      </Button>
    );
  else if (canSubmit && own.length > 0)
    action = <p className="inline-flex h-14 items-center rounded-full bg-foreground/[0.07] px-6 text-base font-medium">Your entry is in. Edit it below.</p>;
  else if (kind === "review")
    action = <p className="inline-flex h-14 items-center rounded-full bg-foreground/[0.07] px-6 text-base font-medium">Entries are being reviewed</p>;
  else if (kind === "voting" && !viewer.signedIn)
    action = <p className="inline-flex h-14 items-center rounded-full bg-foreground/[0.07] px-6 text-base font-medium">Sign in to vote</p>;
  else if (kind === "voting" && remainingVotes !== null)
    action = (
      <p role="status" className="inline-flex h-14 items-center gap-2 rounded-full bg-foreground/[0.07] px-6 text-base font-medium">
        <Heart className="size-5 text-primary" aria-hidden="true" />
        {remainingVotes === 1 ? "1 vote left" : `${remainingVotes} votes left`}
      </p>
    );

  return (
    <article className="relative flex min-h-[calc(100dvh-8rem)] flex-col gap-8">
      <EventArt variant="corners" className="absolute z-20" />
      <div className="mx-auto w-full max-w-5xl">
        <Link
          to="/events"
          className={buttonVariants({ variant: "ghost" })}
          onClick={(clicked) => {
            if (window.history.state?.idx > 0) {
              clicked.preventDefault();
              void navigate(-1);
            }
          }}
        >
          <ArrowLeft aria-hidden="true" /> Events
        </Link>
      </div>

      <EventHero detail={detail} now={now} stage={stage} next={next}>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {action}
          <ShareButton slug={event.slug} />
        </div>
        <StageStepper detail={detail} now={now} />
      </EventHero>

      <div className="mx-auto flex w-full max-w-4xl flex-col gap-16">
      <OwnEntries
        slug={event.slug}
        fields={event.fields}
        submissions={viewer.submissions}
        canEdit={canSubmit}
        canWithdraw={open && !detail.galleryOpen}
        onEdit={(id) => setEditing({ id })}
        onChanged={reload}
      />

      {event.resultsPublished ? (
        <section aria-labelledby="results-heading" className="flex flex-col gap-5">
          <h2 id="results-heading" className="font-heading text-3xl font-semibold">Results</h2>
          <Results detail={detail} />
        </section>
      ) : (
        detail.galleryOpen && (
          <section aria-labelledby="entries-heading" className="flex flex-col gap-5">
            <h2 id="entries-heading" className="font-heading text-3xl font-semibold">Entries</h2>
            <Gallery detail={live} canVote={open && kind === "voting" && viewer.signedIn} onVotes={setVotes} />
          </section>
        )
      )}

      <EventInfo
        detail={detail}
        active={active}
        onChange={(value) => void navigate(value === "about" ? `/events/${event.slug}` : `/events/${event.slug}/${value}`, { replace: true })}
      />

      </div>

      {editing && (
        <EntryDialog
          key={editing.id ?? "new"}
          slug={event.slug}
          eventTitle={event.title}
          fields={event.fields}
          submission={editingEntry}
          onClose={closeDialog}
          onSaved={() => {
            closeDialog();
            reload();
          }}
        />
      )}
    </article>
  );
}
