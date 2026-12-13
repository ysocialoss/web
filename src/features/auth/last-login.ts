export const loginProviders = ["google", "discord", "cns", "github"] as const;
export type LoginProvider = (typeof loginProviders)[number];

const KEY = "last-login";

export function readLastLogin(): LoginProvider | null {
  try {
    const value = localStorage.getItem(KEY);
    return loginProviders.find((provider) => provider === value) ?? null;
  } catch {
    return null;
  }
}

export function rememberLastLogin(provider: LoginProvider) {
  try {
    localStorage.setItem(KEY, provider);
  } catch {
    return;
  }
}
