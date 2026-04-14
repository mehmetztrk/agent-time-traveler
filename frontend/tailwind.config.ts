import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Node type colors
        "node-llm": "#6366f1",
        "node-tool": "#f59e0b",
        "node-router": "#8b5cf6",
        "node-terminal": "#10b981",
        "node-start": "#3b82f6",
        // Branch colors
        "branch-0": "#6366f1",
        "branch-1": "#f43f5e",
        "branch-2": "#10b981",
        "branch-3": "#f59e0b",
        "branch-4": "#8b5cf6",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "slide-in": "slideIn 0.2s ease-out",
      },
      keyframes: {
        slideIn: {
          from: { opacity: "0", transform: "translateX(8px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
