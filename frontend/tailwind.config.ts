import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#050B16",
          900: "#081224",
          800: "#0E1C36",
          700: "#15284A",
          600: "#1F3763",
        },
        tealpulse: {
          400: "#2DD4BF",
          500: "#14B8A6",
          600: "#0D9488",
        },
      },
    },
  },
  plugins: [],
};

export default config;
