import { useEffect, useState } from "react";
import { Phone, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { api } from "@/lib/api";
import { startRinging, stopRinging } from "@/lib/ring-sound";
import { joinDmCall, useVoiceChatSelector } from "@/lib/voice-chat";
import { requestVoiceChatFullscreen } from "@/lib/voice-chat-ui";
import { dropMyRing, useChatCall } from "./dm-calls";

const inThisCall = (session: { dmId: string | null; status: string }, id: string) =>
  session.dmId === id && session.status !== "idle" && session.status !== "ended" && session.status !== "error";

export function CallButton({ id, title, disabled }: { id: string; title: string; disabled?: boolean }) {
  const call = useChatCall(id);
  const inCall = useVoiceChatSelector((session) => inThisCall(session, id));
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <IconButton
      label={inCall ? "Open the call" : call ? "Join the call" : "Start a call"}
      disabled={disabled}
      title={failure ?? undefined}
      data-dm-call-button=""
      onClick={() => {
        if (inCall) return requestVoiceChatFullscreen();
        setFailure(null);
        joinDmCall({ conversationId: id, title }, !call);
      }}
    >
      <Phone aria-hidden="true" />
    </IconButton>
  );
}

export function IncomingCall({ id, title }: { id: string; title: string }) {
  const call = useChatCall(id);
  const ringing = call?.myRingUntil != null;
  const inCall = useVoiceChatSelector((session) => inThisCall(session, id));
  useEffect(() => {
    if (!ringing || inCall) return;
    startRinging();
    return stopRinging;
  }, [ringing, inCall]);
  if (!call || !ringing || inCall) return null;
  const caller = call.participants.find((user) => user.id === call.startedBy) ?? call.participants[0];
  return (
    <div
      role="alertdialog"
      aria-label="Incoming call"
      data-dm-incoming-call=""
      className="flex shrink-0 flex-col gap-3 border-t border-green-500/40 bg-green-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <span className="relative grid size-2 place-items-center">
            <span aria-hidden="true" className="absolute inline-flex size-full animate-ping rounded-full bg-green-500/70 motion-reduce:animate-none" />
            <span className="relative size-2 rounded-full bg-green-500" />
          </span>
          {caller ? `${caller.displayName || caller.handle} is calling` : "Incoming call"}
        </p>
        <p className="truncate text-xs text-muted-foreground">{title}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          size="sm"
          className="bg-green-600 text-white hover:bg-green-600/85"
          onClick={() => {
            dropMyRing(id);
            joinDmCall({ conversationId: id, title }, false);
          }}
        >
          <Phone aria-hidden="true" /> Join
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            dropMyRing(id);
            void api.declineDmCall(id).catch(() => undefined);
          }}
        >
          <PhoneOff aria-hidden="true" /> Decline
        </Button>
      </div>
    </div>
  );
}
