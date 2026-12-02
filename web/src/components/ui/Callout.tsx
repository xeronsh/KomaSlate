import * as React from "react";
import { Callout as RTCallout } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export type CalloutProps = React.ComponentPropsWithoutRef<typeof RTCallout.Root>;

/** Structured status notice backed by official @radix-ui/themes Callout. */
export const Callout = React.forwardRef<HTMLDivElement, CalloutProps>(
  ({ className, size = "1", variant = "soft", ...props }, ref) => (
    <RTCallout.Root
      ref={ref}
      size={size}
      variant={variant}
      className={cn(className)}
      {...props}
    />
  ),
);
Callout.displayName = "Callout";

export const CalloutIcon = RTCallout.Icon;
export const CalloutText = RTCallout.Text;
