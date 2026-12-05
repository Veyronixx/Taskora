/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Archivo"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Archivo"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        surface: {
          DEFAULT: "#0d1113",
          raised: "#11171a",
        },
        accent: {
          DEFAULT: "#6f9bd8",
          soft: "#b5cdf0",
        },
        // Neutrals retinted from banknote paper on ink, so every existing zinc-* class joins the world.
        zinc: {
          50: "#f4f1ea",
          100: "#e8e4d8",
          200: "#d4cfc2",
          300: "#b7b3a8",
          400: "#9a978d",
          500: "#868a84",
          600: "#7e847d",
          700: "#3d4547",
          800: "#263034",
          900: "#172024",
          950: "#0d1113",
        },
      },
    },
  },
  plugins: [],
};
