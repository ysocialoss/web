import { useState, type MouseEvent } from "react";
import { Link } from "react-router";
import { Ban, Code } from "lucide-react";
import { DiscordMark, SpotifyMark, SteamMark, TwitchMark } from "@/components/ui/brand-marks";
import { openLoginPrompt } from "@/features/auth/login-prompt";
import { Faces, FlipChoice, GITHUB_URL, SpeakingWave } from "./landing-features";

const steps = [
  { title: "Make it yours", text: "Tweak your feed how you want it, without bullshit", visual: () => <FlipChoice /> },
  {
    title: "Talk it out",
    text: "With voice posts, voice messages and live voice chats.",
    visual: () => (
      <div className="gl-talk" aria-hidden="true">
        <span className="gl-mini-play" />
        <SpeakingWave count={22} />
      </div>
    ),
  },
  { title: "Bring your homies", text: "Follow friends, DM them, hop on a call.", visual: () => <Faces className="gl-step-faces" /> },
];

export const STEP_MS = 4200;

export function Stepper() {
  const [step, setStep] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  function show(next: number) {
    setLeft(step === next ? null : step);
    setStep(next);
  }
  return (
    <div className="gl-stepper sticker-cut">
      <div className="gl-steps" role="tablist" aria-label="What ysocial is about">
        {steps.map((item, index) => (
          <button
            key={item.title}
            type="button"
            role="tab"
            aria-selected={index === step}
            aria-label={item.title}
            data-done={index < step ? "" : undefined}
            onClick={() => show(index)}
          >
            <i
              key={index === step ? `on-${step}` : "off"}
              onAnimationEnd={index === step ? () => show((step + 1) % steps.length) : undefined}
            />
          </button>
        ))}
      </div>
      <div className="gl-panes">
        {steps.map((item, index) => (
          <div
            key={item.title}
            role="tabpanel"
            className="gl-pane"
            aria-hidden={index !== step}
            inert={index !== step}
            data-active={index === step ? "" : undefined}
            data-leaving={index === left ? "" : undefined}
          >
            <h3>{item.title}</h3>
            <p>{item.text}</p>
            {item.visual()}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfilePreview() {
  return (
    <div className="gl-profile sticker-cut">
      <div className="gl-profile-banner" />
      <div className="gl-profile-body">
        <img className="gl-profile-avatar" src="/landing/face3.webp" alt="" width={80} height={80} draggable={false} />
        <button
          type="button"
          className="gl-profile-follow"
          aria-haspopup="dialog"
          onClick={(event) => openLoginPrompt("follow", { name: "Dust", opener: event.currentTarget })}
        >
          Follow
        </button>
        <b className="gl-profile-name">Dust</b>
        <span className="gl-profile-handle">@dustson</span>
        <span className="gl-profile-pronouns">he/him</span>
        <div className="gl-profile-stats">
          <span><b>1,284</b> followers</span>
          <span><b>312</b> following</span>
          <span><b>97</b> posts</span>
        </div>
        <p className="gl-profile-bio">(╯°o°）╯︵ ┻━┻</p>
        <div className="gl-profile-marks" aria-hidden="true">
          <DiscordMark className="size-4 text-[#5865F2]" />
          <SpotifyMark className="size-4 text-[#1DB954]" />
          <SteamMark className="size-4 text-foreground" />
          <TwitchMark className="size-4 text-[#9146FF]" />
        </div>
      </div>
    </div>
  );
}

export function HeroSides() {
  return (
    <>
      <div className="gl-hero-side gl-hero-side-l">
        <Stepper />
        <Link to="/legal/terms?lang=en#ai" draggable={false} className="sticker-tag sticker-cut gl-tack gl-tack-slop" data-tone="dark">
          <Ban aria-hidden="true" />AI slop
        </Link>
      </div>
      <div className="gl-hero-side gl-hero-side-r">
        <ProfilePreview />
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className="sticker-tag sticker-cut gl-tack gl-tack-built"
          data-tone="white"
        >
          <Code aria-hidden="true" />built with you
        </a>
      </div>
    </>
  );
}

export function scrollToFeed(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("guest-feed")?.scrollIntoView({ behavior: reduce ? "instant" : "smooth" });
}
