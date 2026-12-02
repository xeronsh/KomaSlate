import * as React from "react";
import { Slider as RTSlider } from "@radix-ui/themes";

export type SliderProps = React.ComponentPropsWithoutRef<typeof RTSlider>;

/** Range slider backed by official @radix-ui/themes Slider. */
export const Slider = React.forwardRef<HTMLSpanElement, SliderProps>(
  ({ size = "1", variant = "surface", ...props }, ref) => (
    <RTSlider ref={ref} size={size} variant={variant} {...props} />
  ),
);
Slider.displayName = "Slider";
