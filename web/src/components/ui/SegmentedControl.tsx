import * as React from "react";
import { SegmentedControl as RTSegmentedControl } from "@radix-ui/themes";

export type SegmentedControlProps = React.ComponentPropsWithoutRef<typeof RTSegmentedControl.Root>;

/** Precision segmented view/mode switcher backed by official @radix-ui/themes SegmentedControl. */
export const SegmentedControl = React.forwardRef<HTMLDivElement, SegmentedControlProps>(
  ({ size = "1", variant = "surface", ...props }, ref) => (
    <RTSegmentedControl.Root ref={ref} size={size} variant={variant} {...props} />
  ),
);
SegmentedControl.displayName = "SegmentedControl";

export const SegmentedControlItem = RTSegmentedControl.Item;
