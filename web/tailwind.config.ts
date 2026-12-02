import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ground: "rgb(var(--ks-ground-rgb) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--ks-surface-rgb) / <alpha-value>)",
          elevated: "rgb(var(--ks-surface-elevated-rgb) / <alpha-value>)",
          hover: "rgb(var(--ks-surface-hover-rgb) / <alpha-value>)",
        },
        "dock-bg": "var(--ks-dock-bg)",
        sunken: "rgb(var(--ks-sunken-rgb) / <alpha-value>)",
        hairline: "var(--ks-hairline)",
        "border-strong": "var(--ks-border-strong)",
        specular: "var(--ks-specular)",
        ink: "rgb(var(--ks-ink-rgb) / <alpha-value>)",
        muted: "rgb(var(--ks-muted-rgb) / <alpha-value>)",
        subtle: "rgb(var(--ks-subtle-rgb) / <alpha-value>)",
        amber: {
          DEFAULT: "rgb(var(--ks-amber-rgb) / <alpha-value>)",
          hover: "rgb(var(--ks-amber-hover-rgb) / <alpha-value>)",
          ink: "rgb(var(--ks-amber-ink-rgb) / <alpha-value>)",
          soft: "var(--ks-amber-soft)",
        },
        info: "rgb(var(--ks-info-rgb) / <alpha-value>)",
        success: "rgb(var(--ks-success-rgb) / <alpha-value>)",
        error: "rgb(var(--ks-error-rgb) / <alpha-value>)",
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
        dock: "var(--ks-shadow-dock)",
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
