import * as React from "react";
import { cn } from "../../lib/cn";

export type KbdProps = React.HTMLAttributes<HTMLElement>;

/** Monospace keyboard shortcut cap adhering to the 12px typography floor. */
export const Kbd = React.forwardRef<HTMLElement, KbdProps>(({ className, ...props }, ref) => (
  <kbd
    ref={ref}
    className={cn(
      "inline-flex h-5 min-w-[20px] items-center justify-center rounded-sm border border-hairline bg-sunken px-1.5 font-mono text-xs font-medium leading-none text-muted tabular-nums",
      className,
    )}
    {...props}
  />
));
Kbd.displayName = "Kbd";
