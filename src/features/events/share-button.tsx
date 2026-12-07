import { useEffect, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function ShareButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied && !failed) return;
    const timer = window.setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [copied, failed]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/events/${slug}`);
      setCopied(true);
    } catch {
      setFailed(true);
    }
  }

  const label = copied ? "Link copied" : failed ? "Could not copy the link" : "Copy link";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className="size-14 rounded-full pointer-coarse:size-14 bg-foreground/[0.08] hover:bg-foreground/[0.14]"
            aria-label={label}
            onClick={() => void copy()}
          >
            {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
