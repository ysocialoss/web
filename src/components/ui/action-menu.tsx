import { Fragment, useState, type ReactElement, type ReactNode } from "react";
import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOpenedOnce } from "@/hooks/use-opened-once";
import { deferredTrigger } from "@/components/ui/deferred-trigger";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type ActionMenuItem = {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  destructive?: boolean;
} & (
  | { kind: "link"; to: string; reloadDocument?: boolean }
  | { kind: "action"; onClick: () => void; renderInDrawer?: (trigger: ReactElement) => ReactNode }
);

export function ActionMenu({
  trigger,
  title,
  items,
  hideTitle = false,
  large = false,
  open,
  onOpenChange,
}: {
  /** Optional controlled open state. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: ReactElement;
  title?: ReactNode;
  items: ActionMenuItem[];
  /** Keep the title for screen readers only, without a visible heading. */
  hideTitle?: boolean;
  large?: boolean;
}) {
  const mobile = useIsMobile();
  const [ownOpen, setOwnOpen] = useState(false);
  const drawerOpen = open ?? ownOpen;
  const drawerMounted = useOpenedOnce(mobile && drawerOpen);
  const setDrawerOpen = (next: boolean) => {
    if (open === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  };
  if (mobile) {
    if (!drawerMounted) return deferredTrigger(trigger, () => setDrawerOpen(true));
    return (
      <Drawer showSwipeHandle open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DrawerTrigger render={trigger} />
        <DrawerContent aria-describedby={undefined}>
          {hideTitle ? (
            <DrawerTitle className="sr-only">{title ?? "Menu"}</DrawerTitle>
          ) : (
            <DrawerHeader>
              <DrawerTitle>{title ?? "Menu"}</DrawerTitle>
            </DrawerHeader>
          )}
          <div className="overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {items.map(({ icon: Icon, ...item }) => {
              const className = `${large ? "min-h-12 gap-3.5 text-base [&_svg:not([class*='size-'])]:size-5" : "min-h-12 gap-3 text-base"} w-full justify-start ${item.destructive ? "mt-2 border-t text-destructive hover:text-destructive" : ""}`;
              if (item.kind === "action" && item.renderInDrawer) {
                return (
                  <Fragment key={item.label}>
                    {item.renderInDrawer(<Button type="button" variant="ghost" className={className} disabled={item.disabled}>
                      <Icon aria-hidden="true" />
                      {item.label}
                    </Button>)}
                  </Fragment>
                );
              }
              return (
                <DrawerClose
                  key={item.label}
                  nativeButton={item.kind !== "link"}
                  role={item.kind === "link" ? "link" : undefined}
                  disabled={item.disabled}
                  onClick={item.kind === "action" ? item.onClick : undefined}
                  render={
                    <Button
                      variant="ghost"
                      className={className}
                      nativeButton={item.kind !== "link"}
                      render={
                        item.kind === "link" ? (
                          <Link
                            to={item.to}
                            reloadDocument={item.reloadDocument}
                          />
                        ) : undefined
                      }
                    />
                  }
                >
                  <Icon aria-hidden="true" />
                  {item.label}
                </DrawerClose>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange && ((next) => onOpenChange(next))}>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-52"
      >
        <DropdownMenuGroup aria-label={typeof title === "string" ? title : undefined}>
          {title && !hideTitle && <DropdownMenuLabel>{title}</DropdownMenuLabel>}
          {items.map(({ icon: Icon, ...item }) => (
            <div key={item.label}>
              {item.destructive && <DropdownMenuSeparator />}
              <DropdownMenuItem
                disabled={item.disabled}
                variant={item.destructive ? "destructive" : "default"}
                render={
                  item.kind === "link" ? (
                    <Link to={item.to} reloadDocument={item.reloadDocument} />
                  ) : undefined
                }
                onClick={item.kind === "action" ? item.onClick : undefined}
              >
                <Icon />
                {item.label}
              </DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
