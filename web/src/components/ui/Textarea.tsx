import * as React from "react";
import { TextArea as RTTextArea } from "@radix-ui/themes";
import { cn } from "../../lib/cn";

export type TextareaProps = React.ComponentPropsWithoutRef<typeof RTTextArea>;

/** Multi-line prompt and dialogue editor backed by official @radix-ui/themes TextArea. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <RTTextArea
      ref={ref}
      variant="surface"
      size="2"
      className={cn("w-full", className)}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
