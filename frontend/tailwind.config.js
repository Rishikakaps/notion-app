/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        // Light mode colors (we'll use CSS variables)
        'sidebar': '#f7f7f5',
        'surface': '#ffffff',
        'text-primary': '#1a1a1a',
        'text-secondary': '#6b7280',
        'border': '#e5e7eb',
        'accent': '#2563eb',
        'hover': '#f0f0ef',
        'danger': '#ef4444',
        // Dark mode colors
        'dark-sidebar': '#202020',
        'dark-surface': '#252525',
        'dark-text-primary': '#e8e8e7',
        'dark-text-secondary': '#9b9b9b',
        'dark-border': '#333333',
        'dark-accent': '#4d7cfe',
        'dark-hover': '#2f2f2f',
        'dark-danger': '#f87171'
      }
    }
  },
  plugins: [],
}