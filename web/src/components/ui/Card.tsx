import * as React from "react";
import { Card as RTCard } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export type CardProps = React.ComponentPropsWithoutRef<typeof RTCard>;

/** Layered container surface backed by official @radix-ui/themes Card. */
export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = "surface", size = "2", ...props }, ref) => (
    <RTCard ref={ref} variant={variant} size={size} className={cn(className)} {...props} />
  ),
);
Card.displayName = "Card";
