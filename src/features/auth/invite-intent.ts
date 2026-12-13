export type InviteIntent = { code: string; inviter: string };

const KEY = "invite-intent";

export function rememberInvite(intent: InviteIntent) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(intent));
  } catch {
    return;
  }
}

export function readInvite(): InviteIntent | null {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (
      parsed && typeof parsed === "object" &&
      "code" in parsed && typeof parsed.code === "string" &&
      "inviter" in parsed && typeof parsed.inviter === "string"
    )
      return { code: parsed.code, inviter: parsed.inviter };
  } catch {
    return null;
  }
  return null;
}

export function forgetInvite() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    return;
  }
}

export function cnsLoginHref(invite: InviteIntent | null) {
  return invite ? `/auth/login?invite=${encodeURIComponent(invite.code)}` : "/auth/login";
}
