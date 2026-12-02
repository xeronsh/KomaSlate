import * as React from "react";
import { Tabs as RTTabs } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export const Tabs = RTTabs.Root;

/** Sleek underline tab strip backed by official @radix-ui/themes Tabs.List. */
export const TabsList = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof RTTabs.List>
>(({ className, size = "2", ...props }, ref) => (
  <RTTabs.List
    ref={ref}
    size={size}
    className={cn("[&>.rt-TabsTrigger]:flex-1", className)}
    {...props}
  />
));
TabsList.displayName = "TabsList";

/** Individual tab trigger backed by official @radix-ui/themes Tabs.Trigger. */
export const TabsTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof RTTabs.Trigger>
>(({ className, ...props }, ref) => (
  <RTTabs.Trigger ref={ref} className={cn("cursor-pointer", className)} {...props} />
));
TabsTrigger.displayName = "TabsTrigger";

/** Content panel backed by official @radix-ui/themes Tabs.Content. */
export const TabsContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof RTTabs.Content>
>(({ className, ...props }, ref) => (
  <RTTabs.Content ref={ref} className={cn("focus-visible:outline-none", className)} {...props} />
));
TabsContent.displayName = "TabsContent";
