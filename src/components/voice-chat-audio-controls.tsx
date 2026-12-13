import { cloneElement, useEffect, useRef, useState, type MouseEvent, type ReactElement } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  PhoneOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCanHover } from "@/hooks/use-can-hover";
import { cn } from "@/lib/utils";
import {
  currentMicTrack,
  toggleVoiceChatDeafen,
  toggleVoiceChatMute,
  type VoiceChatSession,
} from "@/lib/voice-chat";
import { rmsLevel } from "@/lib/voice-activity";
import {
  MAX_INPUT_GAIN,
  canPickOutputDevice,
  setInputDevice,
  setInputGain,
  setOutputDevice,
  useAudioDevices,
  useDevicePrefs,
  type AudioDevice,
} from "@/lib/voice-devices";
import { setVoiceVolume, useVoiceVolume } from "@/lib/voice-volume";

export function Tip({ label, children }: { label: string; children: ReactElement }) {
  const canHover = useCanHover();
  if (!canHover) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="top" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export function TapHint({ label, children, className }: { label: string; children: ReactElement<{ onClick?: (event: MouseEvent<HTMLElement>) => void }>; className?: string }) {
  const canHover = useCanHover();
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setOpen(false), 3500);
    return () => clearTimeout(timer);
  }, [open]);
  if (canHover)
    return (
      <Tooltip
        open={hovered || open}
        onOpenChange={(next) => {
          setHovered(next);
          if (!next) setOpen(false);
        }}
      >
        <TooltipTrigger
          render={cloneElement(children, {
            onClick: (event) => {
              children.props.onClick?.(event);
              setOpen(true);
            },
          })}
        />
        <TooltipContent side="top" sideOffset={8}>
          {label}
        </TooltipContent>
      </Tooltip>
    );
  return (
    <span className={cn("relative inline-flex", className)}>
      {cloneElement(children, {
        onClick: (event) => {
          children.props.onClick?.(event);
          setOpen(true);
        },
      })}
      {open && (
        <span
          role="status"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-64 -translate-x-1/2 rounded-md bg-foreground px-3 py-1.5 text-center text-xs text-balance text-background shadow-md"
        >
          {label}
        </span>
      )}
    </span>
  );
}

export const controlGroup = "flex items-center gap-1 rounded-lg border bg-card p-1";

export function LeaveControl({ label, compact = false, onClick }: { label: string; compact?: boolean; onClick: () => void }) {
  return (
    <div className={cn(controlGroup, "border-destructive bg-destructive")}>
      <Tip label={label}>
        <Button
          type="button"
          variant="ghost"
          size={compact ? "icon-sm" : "icon-lg"}
          aria-label={label}
          className={cn(
            "rounded-md text-white hover:bg-white/15 hover:text-white dark:hover:bg-white/15",
            compact ? "w-10" : "w-14 pointer-coarse:w-14",
          )}
          onClick={onClick}
        >
          <PhoneOff />
        </Button>
      </Tip>
    </div>
  );
}

const rowClass =
  "flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent";

function SliderRow({
  label,
  percent,
  max,
  onChange,
}: {
  label: string;
  percent: number;
  max: number;
  onChange: (percent: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2 px-2 py-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted-foreground tabular-nums">{percent}%</span>
      </div>
      <Slider
        min={0}
        max={max}
        step={1}
        value={[percent]}
        thumbLabel={label}
        onValueChange={(value) => onChange(Array.isArray(value) ? value[0] : value)}
      />
    </div>
  );
}

function InputLevel() {
  const bars = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = currentMicTrack();
    const container = bars.current;
    if (!track || !container) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0;
    context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const cells = [...container.children];
    let frame = 0;
    const tick = () => {
      analyser.getFloatTimeDomainData(samples);
      const lit = Math.round(Math.min(1, rmsLevel(samples) * 5) * cells.length);
      cells.forEach((cell, index) => cell.toggleAttribute("data-on", index < lit));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      void context.close();
    };
  }, []);
  return (
    <div className="flex flex-col gap-2 px-2 py-1.5">
      <span className="text-sm font-medium">Input level</span>
      <div ref={bars} className="flex h-5 gap-0.5" aria-hidden="true">
        {Array.from({ length: 28 }, (_, index) => (
          <div key={index} className="flex-1 rounded-[2px] bg-foreground/15 data-on:bg-green-500" />
        ))}
      </div>
    </div>
  );
}

function DevicePicker({
  title,
  devices,
  defaultLabel,
  selected,
  onSelect,
  onBack,
}: {
  title: string;
  devices: AudioDevice[];
  defaultLabel: string;
  selected: string;
  onSelect: (id: string) => void;
  onBack: () => void;
}) {
  const options = [{ id: "", label: systemDefault(defaultLabel) }, ...devices];
  return (
    <div className="flex flex-col gap-1">
      <button type="button" className={cn(rowClass, "justify-start font-medium")} onClick={onBack}>
        <ChevronLeft className="size-4" aria-hidden="true" />
        {title}
      </button>
      <div role="listbox" aria-label={title} className="flex max-h-60 flex-col overflow-y-auto">
        {options.map((device) => (
          <button
            key={device.id || "default"}
            type="button"
            role="option"
            aria-selected={selected === device.id}
            className={rowClass}
            onClick={() => {
              onSelect(device.id);
              onBack();
            }}
          >
            <span className="min-w-0 truncate">{device.label}</span>
            {selected === device.id && <Check className="size-4 shrink-0" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

function systemDefault(name: string) {
  return name ? `System default (${name})` : "System default";
}

function deviceName(devices: AudioDevice[], id: string, defaultLabel: string) {
  return devices.find((device) => device.id === id)?.label ?? systemDefault(defaultLabel);
}

function InputMenu() {
  const [view, setView] = useState<"main" | "devices">("main");
  const { inputs, inputDefault } = useAudioDevices();
  const prefs = useDevicePrefs();
  if (view === "devices")
    return (
      <DevicePicker
        title="Input device"
        devices={inputs}
        defaultLabel={inputDefault}
        selected={prefs.input}
        onSelect={setInputDevice}
        onBack={() => setView("main")}
      />
    );
  return (
    <div className="flex flex-col gap-1">
      <button type="button" className={rowClass} onClick={() => setView("devices")}>
        <span className="flex min-w-0 flex-col">
          <span className="font-medium">Input device</span>
          <span className="truncate text-xs text-muted-foreground">{deviceName(inputs, prefs.input, inputDefault)}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      <SliderRow
        label="Input volume"
        percent={Math.round(prefs.gain * 100)}
        max={MAX_INPUT_GAIN * 100}
        onChange={(percent) => setInputGain(percent / 100)}
      />
      <InputLevel />
    </div>
  );
}

function OutputMenu() {
  const [view, setView] = useState<"main" | "devices">("main");
  const { outputs, outputDefault } = useAudioDevices();
  const prefs = useDevicePrefs();
  const { level, muted } = useVoiceVolume("voice-chat");
  if (view === "devices")
    return (
      <DevicePicker
        title="Output device"
        devices={outputs}
        defaultLabel={outputDefault}
        selected={prefs.output}
        onSelect={setOutputDevice}
        onBack={() => setView("main")}
      />
    );
  return (
    <div className="flex flex-col gap-1">
      {canPickOutputDevice && (
        <button type="button" className={rowClass} onClick={() => setView("devices")}>
          <span className="flex min-w-0 flex-col">
            <span className="font-medium">Output device</span>
            <span className="truncate text-xs text-muted-foreground">{deviceName(outputs, prefs.output, outputDefault)}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      )}
      <SliderRow
        label="Output volume"
        percent={Math.round((muted ? 0 : level) * 100)}
        max={100}
        onChange={(percent) => setVoiceVolume("voice-chat", { level: percent / 100, muted: false })}
      />
    </div>
  );
}

function SplitControl({
  compact,
  toggleLabel,
  menuLabel,
  active,
  disabled,
  onToggle,
  icon,
  menu,
}: {
  compact: boolean;
  toggleLabel: string;
  menuLabel: string;
  active: boolean;
  disabled: boolean;
  onToggle: () => void;
  icon: ReactElement;
  menu: ReactElement;
}) {
  const off = "bg-destructive/15 text-destructive hover:bg-destructive/25 hover:text-destructive dark:hover:bg-destructive/25";
  const shape = "rounded-md";
  return (
    <div className="flex items-center">
      <Tip label={toggleLabel}>
        <Button
          type="button"
          variant="ghost"
          size={compact ? "icon-sm" : "icon-lg"}
          aria-label={toggleLabel}
          aria-pressed={active}
          disabled={disabled}
          className={cn(
            shape,
            !compact && "size-10 pointer-coarse:size-11",
            active && off,
          )}
          onClick={onToggle}
        >
          {icon}
        </Button>
      </Tip>
      <Popover>
        <Tip label={menuLabel}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={menuLabel}
                className={cn(shape, compact ? "h-8 w-5 text-muted-foreground @max-[22rem]/bar:hidden" : "h-10 w-6 text-muted-foreground")}
              >
                <ChevronUp className="size-3.5" />
              </Button>
            }
          />
        </Tip>
        <PopoverContent side="top" align="center" sideOffset={12} className="w-72 gap-1 rounded-lg p-2">
          {menu}
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function MicControl({ chat, compact = false }: { chat: VoiceChatSession; compact?: boolean }) {
  return (
    <SplitControl
      compact={compact}
      toggleLabel={chat.muted ? "Unmute" : "Mute"}
      menuLabel="Input settings"
      active={chat.muted}
      disabled={chat.status !== "live"}
      onToggle={() => void toggleVoiceChatMute()}
      icon={chat.muted ? <MicOff /> : <Mic />}
      menu={<InputMenu />}
    />
  );
}

export function DeafenControl({ chat, compact = false }: { chat: VoiceChatSession; compact?: boolean }) {
  return (
    <SplitControl
      compact={compact}
      toggleLabel={chat.deafened ? "Undeafen" : "Deafen"}
      menuLabel="Output settings"
      active={chat.deafened}
      disabled={chat.status !== "live"}
      onToggle={() => void toggleVoiceChatDeafen()}
      icon={chat.deafened ? <HeadphoneOff /> : <Headphones />}
      menu={<OutputMenu />}
    />
  );
}
