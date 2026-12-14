import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, ShieldCheck, Users } from "lucide-react";
import { ShareCard } from "@/features/sharing/share-card";
import type { Post } from "@/lib/api";
import { loginPageHref } from "@/features/auth/login-prompt";
import { waveHeights } from "./landing-scroll";

export const GITHUB_URL = "https://github.com/ysocialoss";

export const faces = ["/landing/face1.webp", "/landing/face2.webp", "/landing/face3.webp", "/landing/face4.webp"];

const samplePost = {
  id: "00000000-0000-4000-8000-000000000000",
  content: "Free Palestine",
  createdAt: "2026-12-13T12:00:00.000Z",
  likes: 1240,
  replies: 84,
  imageIds: [],
  images: [],
  gif: null,
  song: null,
  voice: null,
  poll: null,
  quote: null,
  voiceChat: null,
  author: { id: "00000000-0000-4000-8000-000000000001", handle: "dustson", displayName: "Dust", avatarUrl: "/landing/face3.webp" },
} as unknown as Post;

export function FlipChoice() {
  const [on, setOn] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setOn((value) => 1 - value), 1600);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="gl-choice" aria-hidden="true">
      {["Latest", "For you"].map((label, index) => (
        <span key={label} data-on={on === index ? "" : undefined}>{label}</span>
      ))}
    </div>
  );
}

let waveObserver: IntersectionObserver | undefined;

function observeWave(element: HTMLElement | null) {
  if (!element || typeof IntersectionObserver === "undefined") return;
  waveObserver ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) target.toggleAttribute("data-on-screen", isIntersecting);
  });
  waveObserver.observe(element);
  return () => {
    waveObserver?.unobserve(element);
    element.removeAttribute("data-on-screen");
  };
}

export function SpeakingWave({ count, className }: { count: number; className?: string }) {
  return (
    <span ref={observeWave} className={`gl-wave gl-wave-speaking ${className ?? ""}`} aria-hidden="true">
      {waveHeights(count).map((height, index) => (
        <i key={index} style={{ "--h": `${height}%`, "--d": `${-((index * 137) % 900)}ms` } as CSSProperties} />
      ))}
    </span>
  );
}

export function Faces({ className }: { className?: string }) {
  return (
    <span className={`gl-faces ${className ?? ""}`} aria-hidden="true">
      {faces.map((src) => <img key={src} src={src} alt="" width={80} height={80} draggable={false} />)}
    </span>
  );
}

export type Feature = { id: string; keep?: boolean; card: () => ReactNode };

export const leftFeatures: Feature[] = [
  {
    id: "feed",
    card: () => (
      <div className="gl-card sticker-cut" data-tone="sky">
        <h3>It's YOUR feed</h3>
        <p>Straight chronological or tweaked for you. Transparently see why a post showed up.</p>
        <FlipChoice />
      </div>
    ),
  },
  {
    id: "voice",
    card: () => (
      <div className="gl-card sticker-cut" data-tone="lime">
        <h3>Talk, don't type</h3>
        <p>Send voice posts, open voice chats, or send voice messages in DMs.</p>
        <SpeakingWave count={28} className="gl-card-wave" />
      </div>
    ),
  },
  {
    id: "community",
    card: () => (
      <div className="gl-card gl-card-quote sticker-cut" data-tone="cream">
        <h3>Built with you, not for you</h3>
        <p>ysocial is open source and community made. Open an issue or just say what annoys you. We read it and build it with, not against you.</p>
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">Check the GitHub <ArrowRight aria-hidden="true" /></a>
      </div>
    ),
  },
  {
    id: "share",
    card: () => (
      <>
        <div className="gl-card gl-card-share sticker-cut" aria-hidden="true">
          <ShareCard post={samplePost} style="sticker" palette="lime" format="portrait" stats />
        </div>
        <p className="gl-card-caption">Share posts with style</p>
      </>
    ),
  },
  {
    id: "data",
    card: () => (
      <div className="gl-card sticker-cut" data-tone="white">
        <h3>Your data is really yours</h3>
        <p>ysocial is made in the EU, so your data is protected by the GDPR. We use fair moderation by humans, so no misunderstanding happens.</p>
        <Link to="/legal/privacy?lang=en" className="gl-card-row"><ShieldCheck aria-hidden="true" />Fair data handling</Link>
      </div>
    ),
  },
];

export const rightFeatures: Feature[] = [
  {
    id: "friends",
    card: () => (
      <div className="gl-card sticker-cut" data-tone="ink">
        <h3>Bring your friends</h3>
        <p>Follow your people, slide into (end-to-end encrypted) DMs, start a call.</p>
        <div className="gl-card-row"><Users aria-hidden="true" />Chat without spies</div>
      </div>
    ),
  },
  {
    id: "live",
    card: () => (
      <div className="gl-card sticker-cut" data-tone="live">
        <h3>Hop in a voice chat</h3>
        <p>Start a voice chat in a post. Friends can join, or just lurk and listen.</p>
        <div className="gl-card-row"><Faces />Live now</div>
      </div>
    ),
  },
  {
    id: "links",
    card: () => (
      <div className="gl-card sticker-cut" data-tone="pink">
        <h3>Link your stuff</h3>
        <p>Show what you play, stream and listen to, right on your profile.</p>
        <div className="gl-chips">
          {["Discord", "Spotify", "Steam", "Twitch", "GitHub", "Apple Music", "Much more"].map((name) => <span key={name}>{name}</span>)}
        </div>
      </div>
    ),
  },
  {
    id: "slop",
    card: () => (
      <div className="gl-card gl-card-echo sticker-cut" data-tone="echo">
        <h3>0,00% AI slop</h3>
        <p>Posts made with generative AI break our rules and get taken down. Text, pics, voice, everything.</p>
      </div>
    ),
  },
  {
    id: "cta",
    keep: true,
    card: () => (
      <div className="gl-card gl-card-cta sticker-cut" data-tone="lime">
        <h3>Vibing with it?</h3>
        <p>Your handle is waiting.</p>
        <Link to={loginPageHref("join")} className="sticker-button sticker-cut">
          Get your handle
        </Link>
      </div>
    ),
  },
];

export const inlineFeatures = leftFeatures.flatMap((feature, index) => {
  const right = rightFeatures.filter((item) => !item.keep)[index];
  return right ? [feature, right] : [feature];
});
