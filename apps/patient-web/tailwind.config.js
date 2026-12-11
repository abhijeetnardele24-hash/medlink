/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        clinical: {
          navy: '#102A43',
          blue: '#2563EB',
          'blue-hover': '#1D4ED8',
          teal: '#0F8F83',
          bg: '#F4F7FA',
          surface: '#FFFFFF',
          'surface-alt': '#EAF0F5',
          body: '#334E68',
          muted: '#627D98',
          border: '#D9E2EC',
          success: '#16866A',
          warning: '#C77800',
          danger: '#C2413B',
        },
      },
    },
  },
  corePlugins: {
    preflight: false,
  },
  plugins: [],
}
