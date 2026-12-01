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
      fontFamily: {
        // Self-hosted (bundled) so the LAN deployment needs no internet.
        sans: ['"Public Sans Variable"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['ui-monospace', '"SF Mono"', '"Cascadia Mono"', 'Consolas', 'monospace'],
      },
      // Fixed product scale (~1.125 steps); 12px is the floor for any text.
      fontSize: {
        '2xs': ['0.75rem', { lineHeight: '1rem' }],          // 12px badges, micro labels
        xs: ['0.8125rem', { lineHeight: '1.25rem' }],        // 13px tables, metadata
        sm: ['0.875rem', { lineHeight: '1.375rem' }],        // 14px body, inputs, buttons
        base: ['1rem', { lineHeight: '1.5rem' }],            // 16px card titles
        lg: ['1.125rem', { lineHeight: '1.625rem' }],
        xl: ['1.375rem', { lineHeight: '1.75rem', letterSpacing: '-0.01em' }], // page titles
        '2xl': ['1.625rem', { lineHeight: '2rem', letterSpacing: '-0.015em' }], // stat figures
      },
      letterSpacing: {
        wide: '0.02em',
        wider: '0.045em',
        widest: '0.08em',
      },
    },
  },
  plugins: [],
};
