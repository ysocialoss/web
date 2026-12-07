import { cloneElement, type MouseEvent, type ReactElement } from "react";

type ClickProps = { onClick?: (event: MouseEvent<HTMLElement>) => void };

export function deferredTrigger(trigger: ReactElement, open: () => void) {
  const element = trigger as ReactElement<ClickProps>;
  return cloneElement(element, {
    onClick: (event: MouseEvent<HTMLElement>) => {
      element.props.onClick?.(event);
      if (!event.defaultPrevented) open();
    },
  });
}
