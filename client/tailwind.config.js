/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#f0faf3', 100: '#d9f2e0', 200: '#b4e5c3', 300: '#82d09d', 400: '#4fb577', 500: '#2e9a5b', 600: '#1f7d48', 700: '#1a6439', 800: '#174f2f', 900: '#134128' },
        sun: { 50: '#fefce8', 100: '#fef3c7', 200: '#fde68a', 400: '#facc15', 500: '#eab308' },
      },
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(16,40,24,.05), 0 4px 14px rgba(16,40,24,.06)' },
    },
  },
  plugins: [],
};
