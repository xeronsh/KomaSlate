import * as React from "react";
import { Kbd as RTKbd } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export type KbdProps = React.ComponentPropsWithoutRef<typeof RTKbd>;

/** Monospace keyboard shortcut cap backed by official @radix-ui/themes Kbd. */
export const Kbd = React.forwardRef<HTMLElement, KbdProps>(({ className, size = "1", ...props }, ref) => (
  <RTKbd ref={ref} size={size} className={cn("font-mono tabular-nums", className)} {...props} />
));
Kbd.displayName = "Kbd";
