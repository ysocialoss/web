import { expect, test, type Page } from "@playwright/test";

const author = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "thread_tester",
  displayName: "Thread tester",
  avatarUrl: null,
};

const ids = new Map<string, string>();
const idOf = (name: string) => {
  if (!ids.has(name)) {
    const n = (ids.size + 1).toString(16).padStart(12, "0");
    ids.set(name, `00000000-0000-4000-8000-${n}`);
  }
  return ids.get(name)!;
};

let clock = 0;
function post(name: string, parent: string | null) {
  clock += 1;
  return {
    id: idOf(name),
    content: `Content of ${name}`,
    author,
    parentId: parent ? idOf(parent) : null,
    topics: [],
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, clock)).toISOString(),
    editedAt: null,
    editExpiresAt: new Date(Date.UTC(2026, 0, 1, 2)).toISOString(),
    likes: 0,
    liked: false,
    replies: 0,
    reposts: 0,
    reposted: false,
  };
}

async function open(
  page: Page,
  focus: string,
  ancestors: ReturnType<typeof post>[],
  replies: ReturnType<typeof post>[],
  focused: ReturnType<typeof post>,
) {
  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { authenticated: false } }),
  );
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts/states?*", (route) =>
    route.fulfill({ json: { viewerId: null, posts: [] } }),
  );
  await page.route(`**/api/posts/${idOf(focus)}/thread`, (route) =>
    route.fulfill({
      json: {
        post: focused,
        ancestors,
        replies,
        truncated: false,
        serverNow: new Date().toISOString(),
      },
    }),
  );
  await page.goto(`/posts/${idOf(focus)}`);
  await expect(page.getByText(`Content of ${focus}`, { exact: true })).toBeVisible();
}

const left = async (page: Page, name: string) => {
  const box = await page.locator(`#post-${idOf(name)} img, #post-${idOf(name)} [data-slot="avatar"]`).first().boundingBox();
  return box ? Math.round(box.x) : null;
};

test("a chain of single replies keeps one indent, and branches indent one step", async ({
  page,
}) => {
  const root = post("root", null);
  const replies = [
    post("a", "root"),
    post("b", "a"),
    post("c", "b"),
    post("d", "c"),
    post("e", "root"),
    post("f", "e"),
    post("g", "e"),
    post("h", "root"),
    post("i", "h"),
    post("j", "h"),
    post("k", "h"),
  ];
  await open(page, "root", [], replies, root);

  const a = await left(page, "a");
  const b = await left(page, "b");
  const c = await left(page, "c");
  const d = await left(page, "d");
  expect(a).not.toBeNull();
  expect(b!).toBeGreaterThan(a!);
  expect(c).toBe(b);
  expect(d).toBe(b);

  const e = await left(page, "e");
  const f = await left(page, "f");
  const g = await left(page, "g");
  expect(f!).toBeGreaterThan(e!);
  expect(g).toBe(f);

  const h = await left(page, "h");
  const i = await left(page, "i");
  expect(i!).toBeGreaterThan(h!);
  await expect(page.locator(`#post-${idOf("j")}`)).toHaveCount(0);
  await expect(page.locator(`#post-${idOf("k")}`)).toHaveCount(0);
  await page.getByRole("button", { name: "Show 2 more replies" }).click();
  expect(await left(page, "j")).toBe(i);
  expect(await left(page, "k")).toBe(i);
});

test("a branch below a chain indents once more than the reply it answers", async ({
  page,
}) => {
  const root = post("root", null);
  const replies = [
    post("a", "root"),
    post("b", "a"),
    post("c", "b"),
    post("d", "c"),
    post("e", "c"),
  ];
  await open(page, "root", [], replies, root);
  const c = await left(page, "c");
  expect(await left(page, "b")).toBe(c);
  expect(await left(page, "d")!).toBeGreaterThan(c!);
  expect(await left(page, "e")).toBe(await left(page, "d"));
});

test("opening a reply indents its replies one step, then follows the same chain rules", async ({
  page,
}) => {
  const root = post("root", null);
  const a = post("a", "root");
  const replies = [post("b", "a"), post("c", "b"), post("d", "c")];
  await open(page, "a", [root], replies, a);
  const own = await left(page, "a");
  const b = await left(page, "b");
  expect(b!).toBeGreaterThan(own!);
  const c = await left(page, "c");
  expect(c!).toBeGreaterThan(b!);
  expect(await left(page, "d")).toBe(c);
});
