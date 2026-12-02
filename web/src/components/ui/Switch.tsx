import * as React from "react";
import { Switch as RTSwitch } from "@radix-ui/themes";

export type SwitchProps = React.ComponentPropsWithoutRef<typeof RTSwitch>;

/** Binary toggle switch backed by official @radix-ui/themes Switch. */
export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ size = "2", variant = "surface", ...props }, ref) => (
    <RTSwitch ref={ref} size={size} variant={variant} {...props} />
  ),
);
Switch.displayName = "Switch";
