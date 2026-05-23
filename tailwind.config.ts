import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        arc: {
          950: '#02050c',
          900: '#0f172a',
          800: '#111827',
          700: '#1f2937',
          600: '#334155',
          500: '#64748b',
          400: '#94a3b8',
          300: '#cbd5e1',
          200: '#e2e8f0',
          100: '#f8fafc',
        },
      },
      boxShadow: {
        soft: '0 30px 80px rgba(10, 23, 52, 0.22)',
      },
    },
  },
  plugins: [],
};

export default config;
