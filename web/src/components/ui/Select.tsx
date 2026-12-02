import * as React from "react";
import { Select as RTSelect } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export const Select = RTSelect.Root;
export const SelectGroup = RTSelect.Group;
export const SelectLabel = RTSelect.Label;
export const SelectItem = RTSelect.Item;
export const SelectSeparator = RTSelect.Separator;

export interface SelectTriggerProps
  extends Omit<React.ComponentPropsWithoutRef<typeof RTSelect.Trigger>, "size"> {
  size?: "sm" | "md";
}

/** Trigger button backed by official @radix-ui/themes Select.Trigger. */
export const SelectTrigger = React.forwardRef<HTMLButtonElement, SelectTriggerProps>(
  ({ className, size: _size, variant = "surface", ...props }, ref) => (
    <RTSelect.Trigger
      ref={ref}
      variant={variant}
      className={cn("w-full", className)}
      {...props}
    />
  ),
);
SelectTrigger.displayName = "SelectTrigger";

/** Floating menu backed by official @radix-ui/themes Select.Content. */
export const SelectContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof RTSelect.Content>
>(({ className, position = "popper", ...props }, ref) => (
  <RTSelect.Content
    ref={ref}
    position={position}
    className={cn("z-popover", className)}
    {...props}
  />
));
SelectContent.displayName = "SelectContent";
