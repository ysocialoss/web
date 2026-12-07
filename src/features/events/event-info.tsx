import { Gift, Info, ScrollText } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { EventDetail } from "./events-api";
import MarkdownView from "./markdown-view";

const tabs = [
  { id: "about", label: "About", icon: Info },
  { id: "rules", label: "Rules", icon: ScrollText },
  { id: "reward", label: "Reward", icon: Gift },
] as const;

export type InfoTab = (typeof tabs)[number]["id"];
export const infoTabIds: readonly string[] = tabs.map((item) => item.id);

export function EventInfo({
  detail,
  active,
  onChange,
}: {
  detail: EventDetail;
  active: InfoTab;
  onChange: (tab: InfoTab) => void;
}) {
  const { event } = detail;
  return (
    <Tabs
      value={active}
      onValueChange={(value) => onChange(value as InfoTab)}
      className="gap-0 rounded-2xl bg-foreground/[0.05] px-4 pt-6 pb-10 sm:px-12 sm:pt-8 sm:pb-14"
    >
      <TabsList variant="line" className="mx-auto h-auto w-full max-w-full justify-center gap-1 overflow-visible p-0 sm:w-fit sm:justify-center">
        {tabs.map(({ id, label, icon: Icon }) => (
          <TabsTrigger key={id} value={id} className="h-11 flex-none gap-1.5 group-data-horizontal/tabs:after:bottom-0 px-2.5 text-base sm:gap-2 sm:px-4 sm:text-lg">
            <Icon aria-hidden="true" />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="mx-auto mt-8 w-full max-w-3xl">
        <TabsContent value="about"><MarkdownView source={event.description} className="text-lg" /></TabsContent>
        <TabsContent value="rules"><MarkdownView source={event.rules} className="text-lg" /></TabsContent>
        <TabsContent value="reward"><MarkdownView source={event.reward} className="text-lg" /></TabsContent>
      </div>
    </Tabs>
  );
}
