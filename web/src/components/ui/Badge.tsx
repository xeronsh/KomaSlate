import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-xs font-medium leading-4",
  {
    variants: {
      variant: {
        neutral: "border-hairline bg-surface-elevated text-muted shadow-specular",
        amber: "border-amber/30 bg-amber-soft text-amber shadow-specular",
        info: "border-info/30 bg-info/15 text-info shadow-specular",
        success: "border-success/30 bg-success/15 text-success shadow-specular",
        error: "border-error/30 bg-error/15 text-error shadow-specular",
        outline: "border-hairline bg-transparent text-muted",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

/** Compact 12px status pill and metadata tag. */
export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, ...props }, ref) => (
    <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
  ),
);
Badge.displayName = "Badge";
