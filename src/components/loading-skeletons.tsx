import type { ReactNode } from "react";
import { Skeleton, SkeletonDelay } from "@/components/ui/skeleton";

export function LoadingSkeleton({
  label,
  children,
  className,
  lockScroll = false,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  lockScroll?: boolean;
}) {
  return (
    <SkeletonDelay>
      <div
        role="status"
        className={className}
        data-skeleton-scroll-lock={lockScroll || undefined}
      >
        <span className="sr-only">{label}</span>
        <div aria-hidden="true">{children}</div>
      </div>
    </SkeletonDelay>
  );
}

export function ComposerSkeleton() {
  return (
    <LoadingSkeleton
      label="Loading post composer…"
      className="mx-auto w-full max-w-xl"
      lockScroll
    >
      <div className="flex h-24 flex-col justify-between rounded-[1.75rem] bg-muted p-2 pl-4 sm:pl-5">
        <Skeleton className="mt-2 h-4 w-40 max-w-[75%] bg-foreground/10" />
        <div className="flex items-center justify-end">
          <Skeleton className="size-9 shrink-0 rounded-full bg-foreground/10" />
        </div>
      </div>
    </LoadingSkeleton>
  );
}

const placeholderLines = [["w-11/12", "w-3/5"], ["w-4/5"], ["w-full", "w-2/3"], ["w-1/2"]];

function PostPlaceholder({ index }: { index: number }) {
  const lines = placeholderLines[index % placeholderLines.length];
  return (
    <div className="py-5">
      <div className="flex items-start gap-3">
        <Skeleton className="size-9 shrink-0 rounded-[30%] [corner-shape:squircle]" />
        <div className="min-w-0 flex-1">
          <div className="flex h-5 items-center gap-2">
            <Skeleton className="h-3.5 w-20 max-w-[35%]" />
            <Skeleton className="h-3 w-16 max-w-[25%]" />
            <Skeleton className="h-3 w-14 max-w-[20%]" />
          </div>
          <div className="mt-2">
            {lines.map((width, line) => (
              <div key={line} className="flex h-5 items-center">
                <Skeleton className={`h-3.5 ${width}`} />
              </div>
            ))}
          </div>
          <div className="-ml-2 mt-1.5 flex items-center gap-1 sm:gap-3">
            {[0, 1, 2, 3].map((action) => (
              <div key={action} className="flex h-8 items-center gap-1.5 px-2">
                <Skeleton className="size-3.5 rounded-full" />
                {action < 3 && <Skeleton className="h-3 w-2" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function PostPlaceholders({ count, divided }: { count: number; divided: boolean }) {
  return (
    <div className={divided ? "divide-y divide-border" : undefined}>
      {Array.from({ length: count }, (_, index) => (
        <PostPlaceholder key={index} index={index} />
      ))}
    </div>
  );
}

export function PostListSkeleton({
  count = 4,
  label = "Loading posts…",
  lockScroll = true,
  divided = true,
}: {
  count?: number;
  label?: string;
  lockScroll?: boolean;
  divided?: boolean;
}) {
  return (
    <LoadingSkeleton label={label} lockScroll={lockScroll}>
      <PostPlaceholders count={count} divided={divided} />
    </LoadingSkeleton>
  );
}

export function ProfileSkeleton() {
  return (
    <LoadingSkeleton label="Loading profile…" lockScroll>
      <div className="relative mb-12">
        <Skeleton className="aspect-3/1 w-full rounded-xl" />
        <Skeleton className="absolute -bottom-8 left-4 size-16 rounded-[30%] ring-4 ring-background [corner-shape:squircle]" />
      </div>
      <div className="flex h-6 items-center">
        <Skeleton className="h-5 w-32" />
      </div>
      <div className="flex h-5 items-center">
        <Skeleton className="h-3.5 w-20" />
      </div>
      <div className="mt-1 flex h-7 items-center">
        <Skeleton className="h-3.5 w-16" />
      </div>
      <div className="mt-2 flex h-5 items-center gap-4">
        {[0, 1, 2].map((stat) => (
          <Skeleton key={stat} className="h-3.5 w-18" />
        ))}
      </div>
      <div className="mt-3 flex h-5 items-center gap-2">
        <Skeleton className="size-3.5" />
        <Skeleton className="h-3 w-32" />
      </div>
      <div className="-mx-1 mt-3 flex h-11 border-b">
        {[0, 1, 2].map((tab) => (
          <div key={tab} className="flex flex-1 items-center justify-center">
            <Skeleton className="h-3.5 w-14" />
          </div>
        ))}
      </div>
      <PostPlaceholders count={3} divided={false} />
    </LoadingSkeleton>
  );
}

export function ProfileCardSkeleton() {
  return (
    <LoadingSkeleton label="Loading account profile…">
      <div className="relative">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="absolute -bottom-5 right-2 size-14 rounded-[30%] ring-4 ring-background [corner-shape:squircle]" />
      </div>
      <div className="mt-7 space-y-2 py-1">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-3 w-20" />
      </div>
    </LoadingSkeleton>
  );
}
