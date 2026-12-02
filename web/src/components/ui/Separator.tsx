import * as React from "react";
import { Separator as RTSeparator } from "@radix-ui/themes";

export type SeparatorProps = React.ComponentPropsWithoutRef<typeof RTSeparator>;

/** Hairline structural divider backed by official @radix-ui/themes Separator. */
export const Separator = React.forwardRef<HTMLSpanElement, SeparatorProps>(
  ({ orientation = "horizontal", size = "4", ...props }, ref) => (
    <RTSeparator ref={ref} orientation={orientation} size={size} {...props} />
  ),
);
Separator.displayName = "Separator";
