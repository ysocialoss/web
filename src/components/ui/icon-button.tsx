import type { ComponentProps } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useCanHover } from "@/hooks/use-can-hover";

const iconTooltip = TooltipPrimitive.createHandle<string>();

export function IconButtonTooltip() {
  return (
    <TooltipPrimitive.Root data-slot="tooltip" handle={iconTooltip}>
      {({ payload }) => payload && <TooltipContent>{payload}</TooltipContent>}
    </TooltipPrimitive.Root>
  );
}

export function IconButton({
  label,
  size = "icon",
  variant = "ghost",
  ...props
}: ComponentProps<typeof Button> & { label: string }) {
  const canHover = useCanHover();
  if (!canHover)
    return <Button size={size} variant={variant} aria-label={label} {...props} />;
  return (
    <TooltipTrigger
      handle={iconTooltip}
      payload={label}
      render={
        <Button size={size} variant={variant} aria-label={label} {...props} />
      }
    />
  );
}

export function IconLink({
  label,
  className,
  ...props
}: ComponentProps<typeof Link> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            aria-label={label}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              className,
            )}
            {...props}
          />
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
