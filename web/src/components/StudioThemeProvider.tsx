import type { ReactNode } from "react";
import { Theme, type ThemeProps } from "@radix-ui/themes";
import { IconContext } from "@phosphor-icons/react";
import { TooltipProvider } from "./ui/Tooltip";
import { useStudioStore, type StudioTheme } from "../stores/studioStore";

const RADIX_THEME_PRESETS: Record<
  StudioTheme,
  Pick<
    ThemeProps,
    "appearance" | "accentColor" | "grayColor" | "panelBackground" | "radius" | "scaling"
  >
> = {
  obsidian: {
    appearance: "dark",
    accentColor: "amber",
    grayColor: "gray",
    panelBackground: "translucent",
    radius: "medium",
    scaling: "95%",
  },
  velvet: {
    appearance: "dark",
    accentColor: "gold",
    grayColor: "sand",
    panelBackground: "translucent",
    radius: "medium",
    scaling: "95%",
  },
  archival: {
    appearance: "light",
    accentColor: "bronze",
    grayColor: "sand",
    panelBackground: "translucent",
    radius: "medium",
    scaling: "95%",
  },
  industrial: {
    appearance: "light",
    accentColor: "tomato",
    grayColor: "slate",
    panelBackground: "solid",
    radius: "small",
    scaling: "95%",
  },
};

export interface StudioThemeProviderProps {
  children: ReactNode;
  themeOverride?: StudioTheme;
}

/**
 * Root @radix-ui/themes + Phosphor Icon + Tooltip provider mapping KomaSlate's 4 cinema themes.
 */
export function StudioThemeProvider({ children, themeOverride }: StudioThemeProviderProps) {
  const storeTheme = useStudioStore((s) => s.theme);
  const active = themeOverride ?? storeTheme;
  const preset = RADIX_THEME_PRESETS[active];

  return (
    <Theme
      {...preset}
      hasBackground
      data-theme={active}
      className="min-h-dvh bg-ground text-ink"
    >
      <TooltipProvider delayDuration={250}>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          {children}
        </IconContext.Provider>
      </TooltipProvider>
    </Theme>
  );
}
