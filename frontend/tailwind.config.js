/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Tissue Lab Modern Color Scheme
        'tissue-primary': '#2563eb',      // Modern blue
        'tissue-secondary': '#1e40af',    // Deep blue
        'tissue-accent': '#10b981',       // Emerald green
        'tissue-dark': '#1f2937',         // Dark gray
        'tissue-light': '#f9fafb',        // Off-white
        'tissue-border': '#e5e7eb',       // Light border
      },
    },
  },
  plugins: [],
}
