/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        army: {
          dark: '#2B310A',      // Drab Dark Brown
          mossDark: '#4B5320',  // Dark Moss Green
          reseda: '#6A7337',    // Reseda Green
          moss: '#929A68',      // Moss Green
          gray: '#AEB3B8',      // French Gray
        },
      },
    },
  },
  plugins: [],
};
