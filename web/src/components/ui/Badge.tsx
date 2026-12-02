import * as React from "react";
import { Badge as RTBadge } from "@radix-ui/themes";
import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn";

export type BadgeVariant = "neutral" | "amber" | "info" | "success" | "error" | "outline";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-sm font-medium",
  {
    variants: {
      variant: {
        neutral: "text-muted",
        amber: "text-amber",
        info: "text-info",
        success: "text-success",
        error: "text-error",
        outline: "text-muted",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color"> {
  variant?: BadgeVariant;
}

function mapBadgeProps(variant: BadgeVariant): {
  rtVariant: "soft" | "surface" | "outline";
  color: "gray" | "amber" | "blue" | "jade" | "red";
} {
  switch (variant) {
    case "amber":
      return { rtVariant: "soft", color: "amber" };
    case "info":
      return { rtVariant: "soft", color: "blue" };
    case "success":
      return { rtVariant: "soft", color: "jade" };
    case "error":
      return { rtVariant: "soft", color: "red" };
    case "outline":
      return { rtVariant: "outline", color: "gray" };
    case "neutral":
    default:
      return { rtVariant: "surface", color: "gray" };
  }
}

/** Compact 12px status pill backed by official @radix-ui/themes Badge. */
export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = "neutral", ...props }, ref) => {
    const mapped = mapBadgeProps(variant);
    return (
      <RTBadge
        ref={ref}
        size="1"
        variant={mapped.rtVariant}
        color={mapped.color}
        className={cn("font-medium whitespace-nowrap", className)}
        {...props}
      />
    );
  },
);
Badge.displayName = "Badge";
