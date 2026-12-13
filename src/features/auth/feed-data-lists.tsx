import type { ReactNode } from "react";
import { Check, Eye, ShieldCheck, X } from "lucide-react";
import { feedDataNever, feedDataUsed } from "./onboarding-choices";

export function FeedDataLists() {
  return (
    <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
      <FeedDataList title="What we use" icon={<Eye aria-hidden="true" className="size-[1.1rem]" />} items={feedDataUsed} mark={Check} />
      <FeedDataList title="What we never do" icon={<ShieldCheck aria-hidden="true" className="size-[1.1rem]" />} items={feedDataNever} mark={X} />
    </div>
  );
}

function FeedDataList({ title, icon, items, mark: Mark }: { title: string; icon: ReactNode; items: string[]; mark: typeof Check }) {
  return (
    <section className="rounded-[1.1rem] bg-foreground/[0.06] p-4">
      <h2 className="mb-2 flex items-center gap-2 font-[family-name:var(--sticker-display)] text-[1.05rem] leading-tight font-extrabold">
        {icon}
        {title}
      </h2>
      <ul className="grid gap-1.5 text-sm text-muted-foreground">
        {items.map((item) => (
          <li key={item} className="flex items-baseline gap-2">
            <Mark aria-hidden="true" className="size-3.5 shrink-0 translate-y-0.5 text-foreground" />
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}
