import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    screens: {
      xs: "360px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        page: "hsl(var(--page-bg))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        "chart-bar": "hsl(var(--chart-bar))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          50: "#F4F5F6",
          100: "#E8EAEE",
          200: "#D1D5DB",
          300: "#9CA3AF",
          400: "#6B7280",
          500: "#4B5563",
          600: "#374151",
          700: "#26292E",
          800: "#1B1E22",
          900: "#111315",
          950: "#0A0B0D",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          hover: "#A6F02E",
          soft: "#EFFFD1",
          50: "#F7FFE5",
          100: "#ECFFC4",
          200: "#DAFF8A",
          300: "#C5FF57",
          400: "#B5FF3D",
          500: "#96E019",
          600: "#6EA80D",
          700: "#4D7C0F",
          800: "#365314",
          900: "#283E10",
          950: "#162407",
        },
        lime: {
          brand: "#B5FF3D",
          hover: "#A6F02E",
          soft: "#EFFFD1",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        success: {
          DEFAULT: "#16A34A",
          foreground: "#FFFFFF",
          subtle: "#F0FDF4",
        },
        warning: {
          DEFAULT: "#D97706",
          foreground: "#FFFFFF",
          subtle: "#FFFBEB",
        },
        danger: {
          DEFAULT: "#E11D48",
          foreground: "#FFFFFF",
          subtle: "#FFF1F2",
        },
        info: {
          DEFAULT: "#0284C7",
          foreground: "#FFFFFF",
          subtle: "#F0F9FF",
        },
      },
      borderRadius: {
        card: "var(--radius-card)",
        xl: "var(--radius-xl)",
        "2xl": "var(--radius-2xl)",
        "3xl": "var(--radius-3xl)",
        full: "9999px",
      },
      boxShadow: {
        subtle: "0 1px 2px rgba(17, 19, 21, 0.03)",
        card: "0 1px 2px rgba(17, 19, 21, 0.03)",
        modal: "0 16px 36px -12px rgba(17, 19, 21, 0.14)",
        glow: "0 0 0 0 transparent",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
      },
      keyframes: {
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pulseGlow: {
          "0%, 100%": { opacity: "0.4" },
          "50%": { opacity: "0.8" },
        },
      },
      animation: {
        "fade-in-up": "fade-in-up 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards",
        pulseGlow: "pulseGlow 3s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
