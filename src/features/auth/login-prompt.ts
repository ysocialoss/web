export type LoginPromptKind =
  | "like"
  | "reply"
  | "repost"
  | "quote"
  | "vote"
  | "voice"
  | "post"
  | "join"
  | "follow"
  | "login"
  | "profile"
  | "invite";

const kinds: readonly LoginPromptKind[] = ["like", "reply", "repost", "quote", "vote", "voice", "post", "join", "follow", "login", "profile", "invite"];

export type LoginPrompt = {
  kind: LoginPromptKind;
  title: string;
  description: string;
  name?: string;
  opener: HTMLElement | null;
};

export function loginPromptCopy(kind: LoginPromptKind, name?: string) {
  switch (kind) {
    case "like":
      return { title: "Show some love", description: "Make an account to like posts. Takes like 20 seconds." };
    case "reply":
      return { title: "Got something to say?", description: "Make an account to reply and join the conversation." };
    case "repost":
      return { title: "Spread the word", description: "Make an account to repost this to your followers." };
    case "quote":
      return { title: "Add your take", description: "Make an account to quote posts with your own words." };
    case "vote":
      return { title: "Cast your vote", description: "Make an account to vote in polls and see who agrees." };
    case "voice":
      return { title: "Pull up", description: "Make an account to join live voice chats." };
    case "post":
      return { title: "Say why", description: "Make an account to post, record voice posts and more." };
    case "follow":
      return {
        title: name ? `Keep up with ${name}` : "Keep up with them",
        description: "Make an account to follow people and see their posts in your feed.",
      };
    case "login":
      return { title: "Welcome back", description: "Log in to pick up where you left off." };
    case "profile":
      return { title: "This could be you", description: "Make an account to get your own profile." };
    case "join":
      return { title: "Grab your handle", description: "" };
    case "invite":
      return { title: "Skip the line", description: "Join ysocial without waiting in the waitlist." };
  }
}

export function loginPageHref(kind: LoginPromptKind, name?: string) {
  const query = new URLSearchParams({ from: kind });
  if (name) query.set("name", name);
  return `/login?${query}`;
}

export function readLoginIntent(search: string) {
  const query = new URLSearchParams(search);
  const from = query.get("from");
  const kind = kinds.find((item) => item === from) ?? "login";
  const name = query.get("name")?.slice(0, 80) || undefined;
  return { kind, name, ...loginPromptCopy(kind, name) };
}

let current: LoginPrompt | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function openLoginPrompt(kind: LoginPromptKind, options: { name?: string; opener?: HTMLElement | null } = {}) {
  const opener = options.opener ?? (typeof document === "undefined" ? null : document.activeElement);
  current = {
    kind,
    name: options.name,
    ...loginPromptCopy(kind, options.name),
    opener: opener && "focus" in opener ? (opener as HTMLElement) : null,
  };
  emit();
}

export function closeLoginPrompt() {
  if (!current) return;
  current = null;
  emit();
}

export function readLoginPrompt() {
  return current;
}

export function subscribeLoginPrompt(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
