import { useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Mic, SlidersHorizontal, Users, X } from "lucide-react";
import "@/features/landing/sticker.css";
import "./login-prompt.css";
import { closeLoginPrompt, loginPageHref, readLoginPrompt, subscribeLoginPrompt, type LoginPrompt } from "./login-prompt";

export function LoginPromptDialog() {
  const prompt = useSyncExternalStore(subscribeLoginPrompt, readLoginPrompt, () => null);
  const [shown, setShown] = useState<LoginPrompt | null>(prompt);
  if (prompt && prompt !== shown) setShown(prompt);
  const login = useRef<HTMLAnchorElement>(null);
  const content = prompt ?? shown;
  return (
    <DialogPrimitive.Root open={prompt !== null} onOpenChange={(open) => !open && closeLoginPrompt()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="login-prompt-backdrop" />
        <DialogPrimitive.Viewport className="login-prompt-viewport">
          <DialogPrimitive.Popup
            className="login-prompt sticker-cut"
            initialFocus={login}
            finalFocus={() => content?.opener ?? true}
          >
            <span className="sticker-hat login-prompt-hat" aria-hidden="true" />
            <span className="sticker-tag sticker-cut login-prompt-tag" data-tone="sky" aria-hidden="true">
              say why
            </span>
            <DialogPrimitive.Close className="login-prompt-close" aria-label="Close">
              <X aria-hidden="true" />
            </DialogPrimitive.Close>
            <DialogPrimitive.Title className="login-prompt-title">{content?.title}</DialogPrimitive.Title>
            {content?.description ? (
              <DialogPrimitive.Description className="login-prompt-text">{content.description}</DialogPrimitive.Description>
            ) : null}
            <ul className="login-prompt-perks">
              <li><SlidersHorizontal aria-hidden="true" />Your feed</li>
              <li><Mic aria-hidden="true" />Voice posts</li>
              <li><Users aria-hidden="true" />Your friends</li>
            </ul>
            <Link
              ref={login}
              to={content ? loginPageHref(content.kind, content.name) : "/login"}
              className="sticker-button sticker-cut login-prompt-go"
              data-size="lg"
              onClick={closeLoginPrompt}
            >
              Log in or register
            </Link>
            <DialogPrimitive.Close className="login-prompt-later">Nah, just looking</DialogPrimitive.Close>
            <p className="login-prompt-legal">
              By signing up you confirm that you are at least 16 and accept the{" "}
              <Link to="/legal/terms?lang=en" onClick={closeLoginPrompt}>Terms</Link>. See how we handle data in the{" "}
              <Link to="/legal/privacy?lang=en" onClick={closeLoginPrompt}>privacy policy</Link> and the{" "}
              <Link to="/legal/imprint?lang=en" onClick={closeLoginPrompt}>imprint</Link>.
            </p>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
