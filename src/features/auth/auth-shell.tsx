import type { ReactNode } from "react";
import { Link } from "react-router";
import { Check } from "lucide-react";
import { SiteWordmark } from "@/components/layout/site-wordmark";
import "@/features/landing/sticker.css";
import "./auth-page.css";

const echoLines = ["say why", "your feed your rules", "say why", "built with you"];
const SOURCE_URL = "https://github.com/ysocialoss";

export function AuthShell({
  children,
  action,
  tag,
  tone = "sky",
  size,
  label,
}: {
  children: ReactNode;
  action?: ReactNode;
  tag: string;
  tone?: "sky" | "white" | "dark";
  size?: "wide";
  label: string;
}) {
  return (
    <div className="ap" data-size={size}>
      <div className="ap-echo" aria-hidden="true">
        {echoLines.map((line, index) => <span key={index}>{`${line} `.repeat(6)}</span>)}
      </div>
      <header className="ap-top">
        <Link to="/" aria-label="ysocial home" className="rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <SiteWordmark rem={5.6} className="ap-wordmark" />
        </Link>
        {action}
      </header>
      <main className="ap-main">
        <section className="ap-card sticker-cut" aria-label={label}>
          <span className="sticker-hat ap-hat" aria-hidden="true" />
          <span className="sticker-tag sticker-cut ap-tag" data-tone={tone} aria-hidden="true">{tag}</span>
          {children}
        </section>
      </main>
      <footer className="ap-foot">
        <Link to="/legal/privacy?lang=en">Privacy</Link>
        <Link to="/legal/terms?lang=en">Terms</Link>
        <Link to="/legal/imprint?lang=en">Imprint</Link>
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">Source code</a>
      </footer>
    </div>
  );
}

export function AuthSteps({ labels, current }: { labels: readonly string[]; current: number }) {
  return (
    <ol className="ap-steps" aria-label="Progress">
      {labels.map((label, index) => (
        <li
          key={label}
          data-state={index < current ? "done" : index === current ? "now" : "next"}
          aria-current={index === current ? "step" : undefined}
        >
          <span className="ap-step-dot">
            {index < current ? <Check aria-label="Done" /> : index + 1}
          </span>
          <span className="ap-step-label">{label}</span>
        </li>
      ))}
    </ol>
  );
}

export function InitialAvatar({ name }: { name: string }) {
  return (
    <span className="ap-avatar grid place-items-center font-bold text-foreground" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
