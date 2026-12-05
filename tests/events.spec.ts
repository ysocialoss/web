import { expect, test, type Page } from "@playwright/test";

const viewer = {
  id: "11111111-1111-4111-8111-111111111111",
  handle: "viewer",
  displayName: "Viewer Vic",
  avatarUrl: null,
  pronouns: "",
  bannerUrl: null,
  bannerCrop: null,
};
const approved = {
  authenticated: true,
  needsOnboarding: false,
  pendingApproval: false,
  ban: null,
  user: viewer,
  avatarUrl: null,
  suggestedHandle: viewer.handle,
};
const iso = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const ids = {
  open: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  voting: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  entryA: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  entryB: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
};
const stage = (id: string, kind: string, title: string, from: number, to: number) => ({
  id,
  kind,
  title,
  blurb: "",
  startsAt: iso(from),
  endsAt: iso(to),
});
const settings = {
  maxSubmissionsPerUser: 1,
  votesPerUser: 1,
  showLiveCounts: true,
  anonymize: false,
  requireReview: true,
  minAccountAgeDays: 0,
};
const fields = [
  { key: "title", label: "Title", type: "text", required: true },
  { key: "story", label: "Story", type: "longtext", required: false },
];
const base = {
  id: ids.open,
  slug: "logo-contest",
  title: "Logo contest",
  tagline: "Design our logo",
  description: "## About\n\nDraw something **bold**.",
  rules: "Be kind.",
  reward: "A badge.",
  visibility: "published",
  settings,
  fields,
  cover: null,
  coverSquare: null,
  resultsPublished: false,
};

async function setup(page: Page, session: unknown) {
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/me", (route) => route.fulfill({ json: session }));
  await page.route("**/api/domains", (route) => route.fulfill({ json: { domains: [], max: 10 } }));
  await page.route("**/api/connections", (route) => route.fulfill({ json: { providers: [] } }));
  await page.route("**/api/notifications/push*", (route) =>
    route.fulfill({
      json: { publicKey: null, subscribed: false, promptDismissed: true, hideContent: false, mutedUntil: null, mutedForever: false },
    }),
  );
  await page.route("**/api/notifications/preferences", (route) => route.fulfill({ json: { mutedKinds: [] } }));
}

test("the events list groups events by phase", async ({ page }) => {
  await setup(page, approved);
  await page.route("**/api/events", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        events: [
          {
            slug: "logo-contest",
            title: "Logo contest",
            tagline: "Design our logo",
            cover: null,
            coverSquare: null,
            phase: "live",
            stage: { kind: "submission", title: "Submissions", endsAt: iso(24) },
            startsAt: iso(-24),
            endsAt: iso(240),
          },
          {
            slug: "old-contest",
            title: "Old contest",
            tagline: "",
            cover: null,
            coverSquare: null,
            phase: "ended",
            stage: null,
            startsAt: iso(-480),
            endsAt: iso(-240),
          },
        ],
      },
    }),
  );
  await page.goto("/events");
  await expect(page.getByRole("heading", { name: "Events", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Happening now" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Past events" })).toBeVisible();
  await page.getByRole("link", { name: /Logo contest/ }).click();
  await expect(page).toHaveURL(/\/events\/logo-contest$/);
});

test("a member sends an entry during the submission stage", async ({ page }) => {
  await setup(page, approved);
  let submitted: unknown = null;
  let entries: unknown[] = [];
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: base,
        stages: [stage("s1", "submission", "Submissions", -24, 24), stage("s2", "voting", "Voting", 24, 72)],
        currentStageId: "s1",
        nextStageId: "s2",
        overridden: false,
        phase: "live",
        galleryOpen: false,
        viewer: { signedIn: true, submissions: entries, votesUsed: 0, votesRemaining: 1 },
      },
    }),
  );
  await page.route("**/api/events/logo-contest/my-submissions", (route) => {
    submitted = route.request().postDataJSON();
    const entry = {
      id: ids.entryA,
      status: "pending",
      data: { title: "Rocket" },
      feedback: null,
      createdAt: iso(0),
      updatedAt: iso(0),
      images: [],
    };
    entries = [entry];
    return route.fulfill({ status: 201, json: entry });
  });

  await page.goto("/events/logo-contest");
  await expect(page.getByRole("heading", { name: "Logo contest" })).toBeVisible();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: "Enter the contest" }).click();
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByText("This is required.")).toBeVisible();
  await page.getByLabel("Title").fill("Rocket");
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("In review")).toBeVisible();
  expect(submitted).toEqual({ data: { title: "Rocket" } });
  await expect(page.getByRole("button", { name: "Enter the contest" })).toHaveCount(0);
  await expect(page.getByText("Your entry is in")).toBeVisible();
});

test("an unsent entry is kept when the popup closes and after a reload", async ({ page }) => {
  await setup(page, approved);
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: base,
        stages: [stage("s1", "submission", "Submissions", -24, 24)],
        currentStageId: "s1",
        nextStageId: null,
        overridden: false,
        phase: "live",
        galleryOpen: false,
        viewer: { signedIn: true, submissions: [], votesUsed: 0, votesRemaining: 1 },
      },
    }),
  );
  await page.goto("/events/logo-contest");
  await page.getByRole("button", { name: "Enter the contest" }).click();
  await page.getByLabel("Title").fill("Rocket");
  await expect(page.getByText("Draft saved on this device")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Continue your entry" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Rocket");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: "Continue your entry" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Rocket");
  await expect(page.getByText("Draft restored and saved on this device")).toBeVisible();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("");
});

test("the story field has a markdown preview", async ({ page }) => {
  await setup(page, approved);
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: base,
        stages: [stage("s1", "submission", "Submissions", -24, 24)],
        currentStageId: "s1",
        nextStageId: null,
        overridden: false,
        phase: "live",
        galleryOpen: false,
        viewer: { signedIn: true, submissions: [], votesUsed: 0, votesRemaining: 1 },
      },
    }),
  );
  await page.goto("/events/logo-contest");
  await page.getByRole("button", { name: "Enter the contest" }).click();
  const story = page.locator("#field-story");
  await story.fill("hello");
  await story.selectText();
  await page.getByRole("button", { name: "Bold" }).last().click();
  await expect(story).toHaveValue("**hello**");
  await page.getByRole("tab", { name: "Preview" }).last().click();
  await expect(page.locator("strong", { hasText: "hello" })).toBeVisible();
});

test("members vote in the gallery and cannot vote on their own entry", async ({ page }) => {
  await setup(page, approved);
  let remaining: number | null = 1;
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: base,
        stages: [stage("s2", "voting", "Voting", -24, 24)],
        currentStageId: "s2",
        nextStageId: null,
        overridden: false,
        phase: "live",
        galleryOpen: true,
        viewer: { signedIn: true, submissions: [], votesUsed: 0, votesRemaining: remaining },
      },
    }),
  );
  const author = (handle: string) => ({
    id: handle === "ana" ? ids.entryA : ids.entryB,
    handle,
    displayName: handle,
    avatarUrl: null,
    paint: null,
    eveStar: null,
  });
  await page.route("**/api/events/logo-contest/submissions*", (route) =>
    route.fulfill({
      json: {
        page: 1,
        pageSize: 24,
        total: 2,
        submissions: [
          { id: ids.entryA, data: { title: "Rocket" }, images: [], author: author("ana"), votes: 0, voted: false, own: false },
          { id: ids.entryB, data: { title: "Mine" }, images: [], author: author("viewer"), votes: 0, voted: false, own: true },
        ],
      },
    }),
  );
  await page.route(`**/api/events/logo-contest/votes/${ids.entryA}`, (route) => {
    remaining = route.request().method() === "PUT" ? 0 : 1;
    return route.fulfill({ json: { votesUsed: 1 - (remaining ?? 0), votesRemaining: remaining } });
  });

  await page.goto("/events/logo-contest");
  await expect(page.getByText("Rocket")).toBeVisible();
  await expect(page.getByRole("button", { name: "Vote" })).toHaveCount(1);
  await page.getByRole("button", { name: "Vote" }).click();
  await expect(page.getByRole("button", { name: "Voted" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("0 votes left")).toBeVisible();
});

test("published results show places and notes", async ({ page }) => {
  await setup(page, { authenticated: false });
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: { ...base, resultsPublished: true },
        stages: [stage("s3", "results", "Results", -24, 24)],
        currentStageId: "s3",
        nextStageId: null,
        overridden: false,
        phase: "ended",
        galleryOpen: true,
        viewer: { signedIn: false, submissions: [], votesUsed: 0, votesRemaining: 1 },
      },
    }),
  );
  await page.route("**/api/events/logo-contest/results", (route) =>
    route.fulfill({
      json: {
        publishedAt: iso(-1),
        results: [
          { place: 1, note: "Clean and bold", id: ids.entryA, data: { title: "Rocket" }, images: [], author: null, votes: 12, voted: false, own: false },
        ],
      },
    }),
  );
  await page.goto("/events/logo-contest");
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  await expect(page.getByText("Clean and bold")).toBeVisible();
  await expect(page.getByText("Anonymous entry")).toBeVisible();
});

test("unknown events show a not found message", async ({ page }) => {
  await setup(page, approved);
  await page.route("**/api/events/missing-one", (route) => route.fulfill({ status: 404, json: { error: "event_not_found" } }));
  await page.goto("/events/missing-one");
  await expect(page.getByRole("heading", { name: "Event not found" })).toBeVisible();
});

test("the share button copies the event link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setup(page, approved);
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: base,
        stages: [stage("s1", "submission", "Submissions", -24, 24)],
        currentStageId: "s1",
        nextStageId: null,
        overridden: false,
        phase: "live",
        galleryOpen: false,
        viewer: { signedIn: true, submissions: [], votesUsed: 0, votesRemaining: 1 },
      },
    }),
  );
  await page.goto("/events/logo-contest");
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/events\/logo-contest$/);
});

test("the schedule is a stepper under the actions and not a tab", async ({ page }) => {
  await setup(page, approved);
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: base,
        stages: [
          stage("s0", "info", "Warm up", -72, -24),
          stage("s1", "submission", "Submissions", -24, 24),
          stage("s2", "voting", "Voting", 24, 72),
        ],
        currentStageId: "s1",
        nextStageId: "s2",
        overridden: false,
        phase: "live",
        galleryOpen: false,
        viewer: { signedIn: true, submissions: [], votesUsed: 0, votesRemaining: 1 },
      },
    }),
  );
  await page.goto("/events/logo-contest");
  const schedule = page.getByRole("region", { name: "Schedule" });
  await expect(schedule).toBeVisible();
  const steps = schedule.getByRole("listitem");
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(1)).toHaveAttribute("aria-current", "step");
  await expect(steps.nth(0)).toContainText("done");
  await expect(steps.nth(2)).toContainText("upcoming");
  await expect(schedule).toContainText("Send in your best entry before time runs out.");
  await expect(page.getByRole("tab")).toHaveCount(3);
  await expect(page.getByRole("tab", { name: "Schedule" })).toHaveCount(0);
});

test("an event link in a post turns into an event card", async ({ page }) => {
  await setup(page, approved);
  await page.route("**/api/events/logo-contest", (route) =>
    route.fulfill({
      json: {
        now: iso(0),
        event: base,
        stages: [stage("s1", "submission", "Submissions", -24, 24)],
        currentStageId: "s1",
        nextStageId: null,
        overridden: false,
        phase: "live",
        galleryOpen: false,
        viewer: { signedIn: true, submissions: [], votesUsed: 0, votesRemaining: 1 },
      },
    }),
  );
  await page.route("**/api/posts/*/link-previews*", (route) => route.fulfill({ json: { links: [], previews: [] } }));
  await page.route("**/api/posts/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/thread", (route) =>
    route.fulfill({
      json: {
        serverNow: iso(0),
        truncated: false,
        ancestors: [],
        replies: [],
        post: {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          parentId: null,
          content: "Join in http://localhost:3000/events/logo-contest",
          author: { id: viewer.id, handle: "viewer", displayName: "Viewer Vic", avatarUrl: null, paint: null, eveStar: null },
          createdAt: iso(-1),
          editedAt: null,
          editExpiresAt: iso(1),
          likes: 0,
          liked: false,
          saved: false,
          pinned: false,
          friendLikes: 0,
          friendLikers: [],
          reposts: 0,
          reposted: false,
          repostAudience: null,
          quotes: 0,
          quote: null,
          replyTo: null,
          replies: 0,
          imageIds: [],
          images: [],
          topics: [],
          mentions: [],
          gif: null,
          song: null,
          poll: null,
          voice: null,
        },
      },
    }),
  );
  await page.goto("/posts/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  await expect(page.getByText("Design our logo")).toBeVisible();
  await expect(page.getByText(/Submissions ends in/)).toBeVisible();
});
