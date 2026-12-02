import * as React from "react";
import { TextField } from "@radix-ui/themes";
import { cva } from "class-variance-authority";
import { cn } from "../../lib/cn";

export const inputVariants = cva("w-full", {
  variants: {
    size: {
      sm: "h-7 text-xs",
      md: "h-8 text-sm",
    },
  },
  defaultVariants: {
    size: "md",
  },
});

export interface InputProps
  extends Omit<React.ComponentPropsWithoutRef<typeof TextField.Root>, "size"> {
  size?: "sm" | "md";
}

export const InputSlot = TextField.Slot;

/** Single-line workbench input backed by official @radix-ui/themes TextField.Root. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, size = "md", type = "text", ...props }, ref) => (
    <TextField.Root
      ref={ref}
      type={type}
      variant="surface"
      size={size === "sm" ? "1" : "2"}
      className={cn("w-full", className)}
      {...props}
    />
  ),
);
Input.displayName = "Input";
