import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ground: "var(--ks-ground)",
        surface: {
          DEFAULT: "var(--ks-surface)",
          elevated: "var(--ks-surface-elevated)",
          hover: "var(--ks-surface-hover)",
        },
        "dock-bg": "var(--ks-dock-bg)",
        sunken: "var(--ks-sunken)",
        hairline: "var(--ks-hairline)",
        "border-strong": "var(--ks-border-strong)",
        specular: "var(--ks-specular)",
        ink: "var(--ks-ink)",
        muted: "var(--ks-muted)",
        subtle: "var(--ks-subtle)",
        amber: {
          DEFAULT: "var(--ks-amber)",
          hover: "var(--ks-amber-hover)",
          ink: "var(--ks-amber-ink)",
          soft: "var(--ks-amber-soft)",
        },
        info: "var(--ks-info)",
        success: "var(--ks-success)",
        error: "var(--ks-error)",
      },
      fontFamily: {
        sans: [
          '"Geist Variable"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Noto Sans CJK SC"',
          '"Microsoft YaHei"',
          "system-ui",
          "sans-serif",
        ],
        mono: [
          '"Geist Mono Variable"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "monospace",
        ],
        wordmark: ['"Instrument Serif"', "Georgia", "serif"],
      },
      fontSize: {
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["13px", { lineHeight: "18px" }],
        base: ["14px", { lineHeight: "20px" }],
        md: ["15px", { lineHeight: "22px" }],
        lg: ["18px", { lineHeight: "24px" }],
        xl: ["20px", { lineHeight: "28px" }],
        "2xl": ["24px", { lineHeight: "32px" }],
      },
      borderRadius: {
        sm: "4px",
        md: "6px",
        lg: "8px",
      },
      zIndex: {
        topbar: "20",
        rail: "20",
        drawer: "40",
        modal: "50",
        popover: "60",
        tooltip: "70",
      },
      boxShadow: {
        popover: "var(--ks-shadow-popover)",
        modal: "var(--ks-shadow-modal)",
        specular: "inset 0 1px 0 var(--ks-specular)",
        dock: "0 16px 40px -8px rgba(0,0,0,0.55), 0 0 0 1px var(--ks-border-strong)",
      },
      transitionTimingFunction: {
        craft: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      transitionDuration: {
        150: "150ms",
      },
    },
  },
  plugins: [],
} satisfies Config;
