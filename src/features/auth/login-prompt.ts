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
  | "profile";

export type LoginPrompt = {
  kind: LoginPromptKind;
  title: string;
  description: string;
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
  }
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
