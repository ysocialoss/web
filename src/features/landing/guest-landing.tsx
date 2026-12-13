import { useEffect, useRef, type MouseEvent, type MouseEventHandler, type PointerEvent } from "react";
import { Link, useLocation } from "react-router";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Feed } from "@/features/feed/feed";
import { useFeed } from "@/features/feed/use-feed";
import { TrendingTopicsStrip } from "@/components/account/trending-topics";
import { SiteLogoLink, SiteWordmark } from "@/components/layout/site-wordmark";
import { openLoginPrompt } from "@/features/auth/login-prompt";
import type { Session } from "@/lib/shared-types";
import { GITHUB_URL, inlineFeatures, leftFeatures, rightFeatures, type Feature } from "./landing-features";
import { HeroSides, scrollToFeed } from "./landing-hero";
import { deckProgress, inlineFeatureAt, railStates } from "./landing-scroll";
import "./sticker.css";
import "./guest-landing.css";

const echoLines = ["say why", "your feed your rules", "built with you", "say why"];

export function GuestLanding({ session, onLogoClick }: { session: Session | null; onLogoClick: MouseEventHandler<HTMLAnchorElement> }) {
  const feed = useFeed(session, undefined, true, undefined, undefined, undefined, "latest");
  const { key: navigationKey } = useLocation();
  const root = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const stage = useRef<HTMLElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const rails = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const page = root.current;
    const scroller = page?.closest<HTMLElement>(".content-scroll");
    if (!page || !scroller) return;
    const driven = [...page.querySelectorAll<HTMLElement>(".gl-hero, .gl-deck, .gl-dock")];
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = scroller.scrollTop;
      const height = scroller.clientHeight;
      const progress = deckProgress(top, height);
      const value = progress.toFixed(4);
      driven.forEach((node) => node.style.setProperty("--gl-p", value));
      header.current?.toggleAttribute("data-scrolled", top > 16);
      deck.current?.toggleAttribute("data-flat", progress >= 1);
      const stageTop = stage.current
        ? stage.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top + top
        : 0;
      rails.current.forEach((rail, side) => {
        if (!rail) return;
        const cards = [...rail.children] as HTMLElement[];
        const keep = cards.findIndex((card) => card.hasAttribute("data-keep"));
        const states = railStates({
          count: cards.length,
          keep: keep >= 0 ? keep : null,
          scrollTop: top,
          stageTop,
          viewportHeight: height,
          lead: 0.55 - side * 0.45,
        });
        cards.forEach((card, index) => {
          card.dataset.state = states[index];
          card.inert = states[index] !== "in";
        });
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  function tilt(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" || !root.current) return;
    root.current.style.setProperty("--gl-mx", ((event.clientX / window.innerWidth) * 2 - 1).toFixed(3));
    root.current.style.setProperty("--gl-my", ((event.clientY / window.innerHeight) * 2 - 1).toFixed(3));
  }

  const join = (event: MouseEvent<HTMLButtonElement>) => openLoginPrompt("join", { opener: event.currentTarget });

  return (
    <div ref={root} className="gl">
      <header ref={header} className="gl-header">
        <SiteLogoLink
          onHomeClick={onLogoClick}
          tooltipSide="bottom"
          className="w-fit cursor-pointer rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {(variation) => <SiteWordmark rem={6.25} variation={variation} className={variation ? undefined : "gl-wordmark"} />}
        </SiteLogoLink>
        <nav className="gl-nav" aria-label="Explore">
          <a href="#guest-feed" onClick={scrollToFeed}>Feed</a>
          <Link to="/events">Events</Link>
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">Source code</a>
        </nav>
        <div className="gl-header-actions">
          <button
            type="button"
            className="gl-ghost"
            aria-haspopup="dialog"
            onClick={(event) => openLoginPrompt("login", { opener: event.currentTarget })}
          >
            Log in
          </button>
          <button type="button" className="sticker-button sticker-cut gl-header-join" aria-haspopup="dialog" onClick={join}>
            Join ysocial
          </button>
        </div>
      </header>

      <section className="gl-hero" onPointerMove={tilt} aria-labelledby="guest-title">
        <div className="gl-echo" aria-hidden="true">
          {echoLines.map((line, index) => <span key={index}>{`${line} `.repeat(8)}</span>)}
        </div>
        <div className="gl-hero-copy">
          <h1 id="guest-title" className="gl-title" aria-label="Say why">
            <span aria-hidden="true">
              Say wh<span className="gl-y">y<span className="sticker-hat gl-y-hat" /></span>
            </span>
          </h1>
          <p className="gl-sub">
            The place to post, talk and hang with your people. <Link to="/legal/feed?lang=en">Your feed, your rules</Link>,{" "}
            <a href="#guest-feed" onClick={scrollToFeed}>voice posts</a> and{" "}
            <a href="#guest-feed" onClick={scrollToFeed}>live voice chats</a>, with{" "}
            <a href="#guest-feed" onClick={scrollToFeed}>your Discord, Spotify and Steam</a> linked.{" "}
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">Built with the community</a>, under the{" "}
            <Link to="/legal/privacy?lang=en">GDPR</Link>, with <Link to="/legal/terms?lang=en#ai">zero AI slop</Link>.
          </p>
          <div className="gl-cta">
            <button type="button" className="sticker-button sticker-cut" data-size="lg" aria-haspopup="dialog" onClick={join}>
              Get your handle <ArrowRight aria-hidden="true" />
            </button>
            <a className="gl-ghost gl-peek" href="#guest-feed" onClick={scrollToFeed}>
              Peek at the feed <ArrowDown aria-hidden="true" />
            </a>
          </div>
        </div>
        <HeroSides />
      </section>

      <section ref={stage} id="guest-feed" className="gl-stage" aria-label="Feed">
        <Rail side="left" features={leftFeatures} register={(node) => (rails.current[0] = node)} />
        <div ref={deck} className="gl-deck">
          <div className="gl-deck-frame" aria-hidden="true" />
          <div className="gl-deck-glare" aria-hidden="true" />
          <Feed
            feed={feed}
            refreshKey={navigationKey}
            header={<TrendingTopicsStrip />}
            showComposer={false}
            surface="latest"
            between={(position) => {
              const index = inlineFeatureAt(position, inlineFeatures.length);
              if (index === null) return null;
              const feature = inlineFeatures[index]!;
              return <div className="gl-inline" data-feature={feature.id}>{feature.card()}</div>;
            }}
          />
        </div>
        <Rail side="right" features={rightFeatures} register={(node) => (rails.current[1] = node)} />
      </section>

      <div className="gl-dock">
        <button type="button" className="sticker-button sticker-cut" data-size="lg" aria-haspopup="dialog" onClick={join}>
          Get your handle
        </button>
      </div>
    </div>
  );
}

function Rail({ side, features, register }: { side: "left" | "right"; features: Feature[]; register: (node: HTMLDivElement | null) => void }) {
  return (
    <aside className="gl-rail" data-side={side} aria-label={side === "left" ? "What you get on ysocial" : "More on ysocial"}>
      <div ref={register} className="gl-rail-stage">
        {features.map((feature) => (
          <div key={feature.id} className="gl-feat" data-feature={feature.id} data-keep={feature.keep ? "" : undefined} data-state="next" inert>
            {feature.card()}
          </div>
        ))}
      </div>
    </aside>
  );
}
