import * as React from "react";
import { ScrollArea as RTScrollArea } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export type ScrollAreaProps = React.ComponentPropsWithoutRef<typeof RTScrollArea>;

/** Scrollable darkroom container backed by official @radix-ui/themes ScrollArea. */
export const ScrollArea = React.forwardRef<HTMLDivElement, ScrollAreaProps>(
  ({ className, type = "auto", scrollbars = "vertical", ...props }, ref) => (
    <RTScrollArea
      ref={ref}
      type={type}
      scrollbars={scrollbars}
      className={cn("w-full", className)}
      {...props}
    />
  ),
);
ScrollArea.displayName = "ScrollArea";
