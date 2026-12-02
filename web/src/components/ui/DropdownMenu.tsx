import * as React from "react";
import { DropdownMenu as RTDropdownMenu } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export const DropdownMenu = RTDropdownMenu.Root;
export const DropdownMenuTrigger = RTDropdownMenu.Trigger;
export const DropdownMenuGroup = RTDropdownMenu.Group;
export const DropdownMenuSub = RTDropdownMenu.Sub;
export const DropdownMenuRadioGroup = RTDropdownMenu.RadioGroup;
export const DropdownMenuCheckboxItem = RTDropdownMenu.CheckboxItem;
export const DropdownMenuRadioItem = RTDropdownMenu.RadioItem;
export const DropdownMenuLabel = RTDropdownMenu.Label;
export const DropdownMenuSeparator = RTDropdownMenu.Separator;
export const DropdownMenuSubTrigger = RTDropdownMenu.SubTrigger;

/** Floating menu popover backed by official @radix-ui/themes DropdownMenu.Content. */
export const DropdownMenuContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof RTDropdownMenu.Content>
>(({ className, sideOffset = 6, align = "end", size = "2", ...props }, ref) => (
  <RTDropdownMenu.Content
    ref={ref}
    size={size}
    sideOffset={sideOffset}
    align={align}
    className={cn("z-popover", className)}
    {...props}
  />
));
DropdownMenuContent.displayName = "DropdownMenuContent";

export interface DropdownMenuItemProps
  extends React.ComponentPropsWithoutRef<typeof RTDropdownMenu.Item> {
  destructive?: boolean;
}

/** Actionable menu item row backed by official @radix-ui/themes DropdownMenu.Item. */
export const DropdownMenuItem = React.forwardRef<HTMLDivElement, DropdownMenuItemProps>(
  ({ className, destructive = false, color, ...props }, ref) => (
    <RTDropdownMenu.Item
      ref={ref}
      color={destructive ? "red" : color}
      className={cn("cursor-pointer", className)}
      {...props}
    />
  ),
);
DropdownMenuItem.displayName = "DropdownMenuItem";

/** Floating submenu content backed by official @radix-ui/themes DropdownMenu.SubContent. */
export const DropdownMenuSubContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof RTDropdownMenu.SubContent>
>(({ className, ...props }, ref) => (
  <RTDropdownMenu.SubContent ref={ref} className={cn("z-popover", className)} {...props} />
));
DropdownMenuSubContent.displayName = "DropdownMenuSubContent";
