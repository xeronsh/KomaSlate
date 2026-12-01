import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center whitespace-nowrap font-medium",
    "transition-colors duration-150 ease-craft select-none",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground",
    "disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary: "border border-transparent bg-amber text-amber-ink hover:bg-amber-hover",
        secondary:
          "border border-hairline bg-sunken text-ink hover:bg-surface-hover hover:border-border-strong",
        ghost: "border border-transparent bg-transparent text-muted hover:bg-surface-hover hover:text-ink",
        outline:
          "border border-hairline bg-transparent text-ink hover:bg-surface-hover hover:border-border-strong",
        danger: "border border-error/40 bg-error/15 text-error hover:bg-error/25",
      },
      size: {
        sm: "h-7 px-2.5 gap-1.5 rounded-md text-xs",
        md: "h-8 px-3 gap-1.5 rounded-md text-sm",
        lg: "h-9 px-4 gap-2 rounded-md text-base",
        icon: "h-8 w-8 p-0 rounded-md text-sm",
        "icon-sm": "h-7 w-7 p-0 rounded-md text-xs",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render the child element directly with button styles via Radix Slot. */
  asChild?: boolean;
}

/** Primary action and workbench trigger button adhering to the 28/32/36px control scale. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        {...(!asChild ? { type: type ?? "button" } : {})}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
