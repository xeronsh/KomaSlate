import * as React from "react";
import { Tooltip as RTTooltip } from "@radix-ui/themes";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "../../lib/cn";

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = RTTooltip;

export interface SimpleTooltipProps {
  content?: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  delayDuration?: number;
  disabled?: boolean;
  children: React.ReactElement;
}

/** Hover tooltip backed by official @radix-ui/themes Tooltip. */
export function SimpleTooltip({
  content,
  side = "top",
  align = "center",
  delayDuration,
  disabled = false,
  children,
}: SimpleTooltipProps) {
  if (disabled || content === undefined || content === null || content === "") {
    return children;
  }

  return (
    <RTTooltip
      content={content}
      side={side}
      align={align}
      delayDuration={delayDuration}
      className={cn("z-tooltip")}
    >
      {children}
    </RTTooltip>
  );
}
