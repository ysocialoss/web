import { useState } from "react";
import { Check } from "lucide-react";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { StatusIndicator, statusLabels } from "@/components/status-indicator";
import type { PresenceStatus } from "@/lib/api";
import { setPresencePreference, usePresencePreference, useShownStatus } from "@/lib/presence";
import { cn } from "@/lib/utils";

const options: { value: PresenceStatus; description: string }[] = [
  { value: "online", description: "Switches to Idle or Offline on its own." },
  { value: "idle", description: "Show as away." },
  { value: "dnd", description: "No pushes or ringing." },
  { value: "offline", description: "Appear offline." },
];

export function StatusMenu() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const preference = usePresencePreference();
  const shown = useShownStatus();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={250}
        closeDelay={200}
        aria-label={`Status: ${statusLabels[shown]}`}
        className="grid w-8 shrink-0 place-items-center self-stretch rounded-lg outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted max-md:w-10"
      >
        <StatusIndicator status={shown} className="size-[0.85rem]" />
      </PopoverTrigger>
      <PopoverContent side="left" align="start" sideOffset={8} className="w-72 gap-1 p-2" aria-label="Status">
        <PopoverTitle className="sr-only">Status</PopoverTitle>
        <PopoverDescription className="sr-only">Choose how you appear and whether you get notifications.</PopoverDescription>
        {options.map(({ value, description }) => (
          <button
            key={value}
            type="button"
            role="menuitemradio"
            aria-checked={preference === value}
            onClick={async () => {
              setError("");
              const failure = await setPresencePreference(value);
              if (failure) setError(failure);
              else setOpen(false);
            }}
            className={cn(
              "flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 max-md:py-3",
              preference === value && "bg-muted",
            )}
          >
            <span className="mt-1 grid size-[0.85rem] shrink-0 place-items-center">
              <StatusIndicator status={value} className="size-[0.85rem]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{statusLabels[value]}</span>
              <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
            {preference === value && <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
          </button>
        ))}
        {error && <p role="alert" className="px-2 text-xs text-destructive">{error}</p>}
      </PopoverContent>
    </Popover>
  );
}
