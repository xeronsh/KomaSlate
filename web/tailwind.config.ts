import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ground: "var(--ks-ground)",
        surface: "var(--ks-surface)",
        sunken: "var(--ks-sunken)",
        hairline: "var(--ks-hairline)",
        ink: "var(--ks-ink)",
        muted: "var(--ks-muted)",
        amber: {
          DEFAULT: "var(--ks-amber)",
          ink: "var(--ks-amber-ink)",
          soft: "var(--ks-amber-soft)",
        },
        info: "var(--ks-info)",
        success: "var(--ks-success)",
        error: "var(--ks-error)",
      },
      fontFamily: {
        sans: [
          "Inter",
          "PingFang SC",
          "Hiragino Sans GB",
          "Microsoft YaHei",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
