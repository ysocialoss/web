import { useState } from "react";
import { Phone } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { joinDmCall, useVoiceChatSelector } from "@/lib/voice-chat";
import { inThisCall } from "./call-banner";
import { useChatCall } from "./dm-calls";

export function CallButton({ id, title, disabled }: { id: string; title: string; disabled?: boolean }) {
  const call = useChatCall(id);
  const inCall = useVoiceChatSelector((session) => inThisCall(session, id));
  const [failure, setFailure] = useState<string | null>(null);
  return (
    <IconButton
      label={inCall ? "In the call" : call ? "Join the call" : "Start a call"}
      disabled={disabled || inCall}
      title={failure ?? undefined}
      data-dm-call-button=""
      onClick={() => {
        setFailure(null);
        joinDmCall({ conversationId: id, title }, !call);
      }}
    >
      <Phone aria-hidden="true" />
    </IconButton>
  );
}
