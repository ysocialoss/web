import { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { countFormat } from "@/lib/count-format";

const formatter = new Intl.NumberFormat(undefined, countFormat);

export function Count({ value }: { value: number }) {
  const [initial] = useState(value);
  const [animated, setAnimated] = useState(false);
  const [shown, setShown] = useState(value);
  if (!animated && value !== initial) setAnimated(true);
  useEffect(() => {
    if (!animated) return;
    const frame = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(frame);
  }, [animated, value]);
  if (!animated) return <span className="inline-block py-[0.3125em] leading-none whitespace-nowrap">{formatter.format(value)}</span>;
  return <NumberFlow format={countFormat} value={shown} />;
}
