import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "../../lib/cn";

export type SliderProps = React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>;

/** Accessible range slider built on @radix-ui/react-slider. */
export const Slider = React.forwardRef<
  React.ComponentRef<typeof SliderPrimitive.Root>,
  SliderProps
>(({ className, value, defaultValue, ...props }, ref) => {
  const thumbCount = (value ?? defaultValue ?? [0]).length;

  return (
    <SliderPrimitive.Root
      ref={ref}
      value={value}
      defaultValue={defaultValue}
      className={cn(
        "relative flex w-full touch-none select-none items-center py-1.5",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full border border-hairline bg-sunken">
        <SliderPrimitive.Range className="absolute h-full bg-amber" />
      </SliderPrimitive.Track>
      {Array.from({ length: thumbCount }, (_, idx) => (
        <SliderPrimitive.Thumb
          key={idx}
          className={cn(
            "block size-3 rounded-full border border-border-strong bg-ink shadow-popover",
            "transition-[width,height,border-color,box-shadow] duration-150 ease-craft",
            "hover:size-3.5 hover:border-amber hover:ring-2 hover:ring-amber/30",
            "active:size-3.5 active:border-amber active:ring-2 active:ring-amber/40",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground",
          )}
        />
      ))}
    </SliderPrimitive.Root>
  );
});
Slider.displayName = SliderPrimitive.Root.displayName;
