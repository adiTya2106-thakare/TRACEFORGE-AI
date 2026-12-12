/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ivory: "#F4F1E8",
        forest: "#243D32",
        "deep-forest": "#172B23",
        lime: "#D8F36A",
        copper: "#B85436",
        champagne: "#E8DFCD",
        sage: "#68766D",
        porcelain: "#FFFFFF",
        stone: "#D9DCD2",
      },
      fontFamily: {
        display: ["'Space Grotesk'", "system-ui", "sans-serif"],
        sans: ["'Manrope'", "system-ui", "-apple-system", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
