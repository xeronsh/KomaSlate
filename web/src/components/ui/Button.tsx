import * as React from "react";
import { Button as RTButton, IconButton as RTIconButton } from "@radix-ui/themes";
import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn";

export type ButtonVariant =
  | "primary"
  | "accent"
  | "secondary"
  | "outline"
  | "ghost"
  | "glass"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";

/** Utility class recipe kept for compatibility with non-Button elements styled like buttons. */
export const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors duration-150 ease-craft select-none",
  {
    variants: {
      variant: {
        primary: "bg-amber text-amber-ink hover:bg-amber-hover",
        accent: "bg-amber text-amber-ink hover:bg-amber-hover",
        secondary: "bg-surface-elevated text-ink hover:bg-surface-hover",
        outline: "border border-hairline bg-transparent text-ink hover:bg-surface-hover",
        ghost: "bg-transparent text-muted hover:bg-surface-hover hover:text-ink",
        glass: "border border-white/15 bg-black/75 text-white backdrop-blur-md hover:bg-black/90",
        danger: "bg-error/15 text-error hover:bg-error/25",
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

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

function mapRtVariant(variant: ButtonVariant): {
  rtVariant: "solid" | "soft" | "surface" | "ghost";
  color?: "amber" | "gray" | "red";
  extraClass?: string;
} {
  switch (variant) {
    case "primary":
      return {
        rtVariant: "solid",
        color: "gray",
        extraClass:
          "bg-[var(--ks-primary-bg)] text-[var(--ks-primary-ink)] hover:bg-[var(--ks-primary-hover)] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.28)]",
      };
    case "accent":
      return { rtVariant: "solid", extraClass: "bg-amber text-amber-ink hover:bg-amber-hover" };
    case "secondary":
      return { rtVariant: "soft", color: "gray" };
    case "outline":
      return { rtVariant: "surface", color: "gray" };
    case "ghost":
      return { rtVariant: "ghost", color: "gray" };
    case "danger":
      return { rtVariant: "soft", color: "red" };
    case "glass":
      return {
        rtVariant: "surface",
        color: "gray",
        extraClass:
          "border border-white/15 bg-black/75 text-white backdrop-blur-md hover:bg-black/90 shadow-none",
      };
  }
}

/** Studio button backed by official @radix-ui/themes Button & IconButton. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "secondary", size = "md", asChild = false, type, ...props }, ref) => {
    const mapped = mapRtVariant(variant);
    const isIcon = size === "icon" || size === "icon-sm";
    const physicsClass =
      "transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.985]";

    if (isIcon) {
      return (
        <RTIconButton
          ref={ref}
          asChild={asChild}
          {...(!asChild ? { type: type ?? "button" } : {})}
          variant={mapped.rtVariant}
          color={mapped.color}
          size={size === "icon-sm" ? "1" : "2"}
          className={cn(
            size === "icon-sm" ? "h-7 w-7" : "h-8 w-8",
            physicsClass,
            mapped.extraClass,
            className,
          )}
          {...props}
        />
      );
    }

    const rtSize = size === "sm" ? "1" : size === "lg" ? "3" : "2";
    return (
      <RTButton
        ref={ref}
        asChild={asChild}
        {...(!asChild ? { type: type ?? "button" } : {})}
        variant={mapped.rtVariant}
        color={mapped.color}
        size={rtSize}
        className={cn("font-medium", physicsClass, mapped.extraClass, className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
