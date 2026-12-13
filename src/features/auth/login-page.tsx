import { useState } from "react";
import { Link, useLocation } from "react-router";
import { usePageTitle } from "@/hooks/use-page-title";
import { AuthShell, InitialAvatar } from "./auth-shell";
import { cnsLoginHref, readInvite } from "./invite-intent";
import { readLastLogin, rememberLastLogin, type LoginProvider } from "./last-login";
import { readLoginIntent } from "./login-prompt";

const providers: { id: LoginProvider; name: string; ready: boolean }[] = [
  { id: "google", name: "Google", ready: false },
  { id: "discord", name: "Discord", ready: false },
  { id: "cns", name: "CNS", ready: true },
  { id: "github", name: "GitHub", ready: false },
];

const signInErrors: Record<string, string> = {
  account_banned: "This account is banned.",
  account_deleted: "This account was removed.",
};

export function LoginPage() {
  const { search } = useLocation();
  const [intent] = useState(() => readLoginIntent(search));
  const [invite] = useState(() => (intent.kind === "invite" ? readInvite() : null));
  const [last] = useState(readLastLogin);
  const error = new URLSearchParams(search).get("error");
  const inviter = invite?.inviter || intent.name;
  usePageTitle(intent.kind === "login" ? "Log in" : "Join ysocial");

  return (
    <AuthShell
      label="Log in or register"
      tag="say why"
      action={<Link to="/" className="ap-top-link">Back to the feed</Link>}
    >
      {intent.kind === "invite" && inviter && (
        <p className="ap-flag"><InitialAvatar name={inviter} />Invited by {inviter}</p>
      )}
      <h1 className="ap-title">{intent.title}</h1>
      {intent.description && <p className="ap-text">{intent.description}</p>}
      {error !== null && (
        <p role="alert" className="ap-error">{signInErrors[error] ?? "That didn't work. Give it another try."}</p>
      )}
      <ul className="ap-providers">
        {providers.map((provider) => (
          <li key={provider.id}>
            {provider.ready ? (
              <a
                href={cnsLoginHref(invite)}
                className="ap-provider"
                onClick={() => rememberLastLogin(provider.id)}
              >
                <span className="ap-logo" data-provider={provider.id} aria-hidden="true" />
                Continue with {provider.name}
                {last === provider.id && (
                  <span className="sticker-tag sticker-cut ap-last" data-tone="white">Last used</span>
                )}
              </a>
            ) : (
              <span
                className="ap-provider"
                role="button"
                tabIndex={0}
                aria-disabled="true"
                aria-describedby={`login-soon-${provider.id}`}
              >
                <span className="ap-logo" data-provider={provider.id} aria-hidden="true" />
                Continue with {provider.name}
                <span className="ap-provider-note" aria-hidden="true">Soon</span>
                <span className="ap-tip" role="tooltip" id={`login-soon-${provider.id}`}>Coming soon</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      <Link to="/" className="ap-later">Nah, just looking</Link>
    </AuthShell>
  );
}
