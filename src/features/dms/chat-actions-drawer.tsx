import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactElement } from "react";
import { Bell, BellOff, EyeOff, LogOut, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { dmApi, type Conversation } from "./dm-api";
import { readContext, type Context } from "./dm-context";
import type { LocalDevice } from "./dm-crypto";
import { GroupInfo } from "./group-info";
import { SecurityCodes } from "./security-codes";

const itemClass = "min-h-12 w-full justify-start gap-3 text-base";

/**
 * The chat's ⋯ menu, opened by long-pressing a row in the Messages list on a phone.
 * Every action stacks its own drawer here, so nothing opens the chat.
 */
export function ChatActionsDrawer({ conversation, title, device, onOpenChange, onChange, renderCloseConfirmation }: {
  conversation: Conversation | null;
  title: string;
  device: LocalDevice;
  onOpenChange: (open: boolean) => void;
  onChange: () => void;
  renderCloseConfirmation: (trigger: ReactElement, id: string) => ReactElement;
}) {
  const group = conversation?.kind === "group";
  const id = conversation?.id;
  // Group info and the codes need the chat's verified members, loaded when the drawer opens.
  // Kept with the chat it belongs to, so a different row never shows another chat's details.
  const [loaded, setLoaded] = useState<{ id: string; context: Context }>();
  const context = loaded && loaded.id === id ? loaded.context : undefined;
  const [infoOpen, setInfoOpen] = useState(false);
  const [codesOpen, setCodesOpen] = useState(false);
  const load = useCallback((signal?: AbortSignal) => {
    if (!id) return;
    readContext(id, device, signal).then((next) => { if (!signal?.aborted) setLoaded({ id, context: next }); }).catch(() => {});
  }, [id, device]);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const item = (icon: ReactElement, label: string, ready = true) => (
    <Button type="button" variant="ghost" className={itemClass} disabled={!ready}>{icon}{label}</Button>
  );
  return (
    <Drawer showSwipeHandle open={!!conversation} onOpenChange={(open) => {
      if (!open) {
        setInfoOpen(false);
        setCodesOpen(false);
      }
      onOpenChange(open);
    }}>
      <DrawerContent aria-describedby={undefined}>
        <DrawerTitle className="px-4 pt-1 text-center text-sm font-medium">{title}</DrawerTitle>
        <div className="overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {conversation && (
            <Button
              type="button"
              variant="ghost"
              className={itemClass}
              onClick={() => {
                void dmApi.mute(conversation.id, !conversation.muted).then(onChange).catch(() => undefined);
                onOpenChange(false);
              }}
            >
              {conversation.muted ? <Bell aria-hidden="true" /> : <BellOff aria-hidden="true" />}
              {conversation.muted ? "Unmute conversation" : "Mute conversation"}
            </Button>
          )}
          {group && (context
            ? <GroupInfo trigger={item(<Users aria-hidden="true" />, "Group info")} open={infoOpen} onOpenChange={setInfoOpen}
                context={context} device={device} onChange={() => { onChange(); load(); }} />
            : item(<Users aria-hidden="true" />, "Group info", false))}
          {context
            ? <SecurityCodes trigger={item(<ShieldCheck aria-hidden="true" />, "Security code")} open={codesOpen} onOpenChange={setCodesOpen} context={context} />
            : item(<ShieldCheck aria-hidden="true" />, "Security code", false)}
          {conversation && renderCloseConfirmation(
            <Button type="button" variant="ghost" className={`${itemClass} mt-2 border-t text-destructive hover:text-destructive`}>
              {group ? <LogOut aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
              {group ? "Leave group" : "Close conversation"}
            </Button>,
            conversation.id,
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/**
 * Touch long-press (450 ms, like messages) for a list: `bind(item)` gives one row its handlers.
 * It fires once per press and swallows the tap that would otherwise follow.
 */
export function useLongPress<T>(onLongPress: (item: T) => void, enabled: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    clearTimeout(timer.current);
    start.current = null;
  };
  return (item: T) => ({
    onPointerDown(event: PointerEvent) {
      fired.current = false;
      if (!enabled || event.pointerType !== "touch" || !event.isPrimary) return;
      start.current = { x: event.clientX, y: event.clientY };
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        fired.current = true;
        start.current = null;
        navigator.vibrate?.(10);
        onLongPress(item);
      }, 450);
    },
    onPointerMove(event: PointerEvent) {
      if (start.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClickCapture(event: React.MouseEvent) {
      if (!fired.current) return;
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu(event: React.MouseEvent) {
      if (enabled) event.preventDefault();
    },
  });
}
