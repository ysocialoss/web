import * as React from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { cn } from "cn";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

const PopoverMobileContext = React.createContext(false);

type PopoverProps = Omit<
  PopoverPrimitive.Root.Props,
  "handle" | "onOpenChange"
> & {
  onOpenChange?: (
    open: boolean,
    details:
      | PopoverPrimitive.Root.ChangeEventDetails
      | Parameters<
          NonNullable<React.ComponentProps<typeof Drawer>["onOpenChange"]>
        >[1],
  ) => void;
};

function Popover({ ...props }: PopoverProps) {
  const mobile = useIsMobile();
  return (
    <PopoverMobileContext.Provider value={mobile}>
      {mobile ? (
        <Drawer showSwipeHandle {...props} />
      ) : (
        <PopoverPrimitive.Root data-slot="popover" {...props} />
      )}
    </PopoverMobileContext.Provider>
  );
}

function PopoverTrigger({
  openOnHover,
  delay,
  closeDelay,
  ...props
}: Omit<PopoverPrimitive.Trigger.Props, "handle">) {
  const mobile = React.useContext(PopoverMobileContext);
  if (mobile) return <DrawerTrigger {...props} />;
  return (
    <PopoverPrimitive.Trigger
      data-slot="popover-trigger"
      openOnHover={openOnHover}
      delay={delay}
      closeDelay={closeDelay}
      {...props}
    />
  );
}

function PopoverContent({
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  container,
  ...props
}: Omit<PopoverPrimitive.Popup.Props, "render" | "className" | "style"> & {
    container?: PopoverPrimitive.Portal.Props["container"];
  } &
  Pick<React.ComponentProps<"div">, "className" | "style"> &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  const mobile = React.useContext(PopoverMobileContext);
  if (mobile) {
    return (
      <DrawerContent
        {...props}
        container={container}
        className="pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <div
          className={cn(
            "flex min-h-0 flex-col gap-2.5 overflow-y-auto overscroll-contain p-4 [&>*]:shrink-0",
            className,
            "w-full max-w-none",
          )}
        >
          {props.children}
        </div>
      </DrawerContent>
    );
  }
  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="isolate z-(--overlay-z,50)"
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "z-50 flex w-72 origin-(--transform-origin) flex-col gap-2.5 rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-0.5 text-sm", className)}
      {...props}
    />
  );
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  const mobile = React.useContext(PopoverMobileContext);
  if (mobile) return <DrawerTitle className={className} {...props} />;
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn("font-medium", className)}
      {...props}
    />
  );
}

function PopoverDescription({
  className,
  ...props
}: PopoverPrimitive.Description.Props) {
  const mobile = React.useContext(PopoverMobileContext);
  if (mobile) return <DrawerDescription className={className} {...props} />;
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={cn("text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
};
