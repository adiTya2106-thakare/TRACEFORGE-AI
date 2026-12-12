/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          main: "#080D18",
          sidebar: "#0B1220",
          card: "#111B2D",
          elevated: "#172338",
        },
        accent: {
          primary: "#39BDF8",
          secondary: "#8B7CFF",
        },
        status: {
          success: "#22C55E",
          warning: "#F5B942",
          critical: "#F05252",
        },
        text: {
          main: "#F1F5F9",
          secondary: "#94A3B8",
        },
        border: {
          subtle: "#263449",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
