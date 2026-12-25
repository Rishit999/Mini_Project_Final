/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Crimson Power palette
        bg: '#101113',
        sidebar: '#0C0D0F',
        panel: '#1A1B1E',
        border: '#2A2C30',
        accent: {
          DEFAULT: '#F0323C',
          hover: '#D92830',
        },
        'on-accent': '#FFFFFF',
        text: {
          DEFAULT: '#F5F5F5',
          muted: '#A3A6AB',
        },
        success: '#34D399',
        warning: '#FBBF24',
        danger: '#FF7A80',

        // Legacy compatibility mappings
        charcoal: { DEFAULT: '#101113', 50: '#1A1B1E', 100: '#101113', 200: '#0C0D0F' },
        navy: { DEFAULT: '#0C0D0F', 50: '#1A1B1E', 100: '#0C0D0F', 200: '#101113' },
        electric: { DEFAULT: '#F0323C', 50: '#fff1f2', 100: '#ffe4e6', 200: '#fecdd3', 300: '#fda4af', 400: '#fb7185', 500: '#F0323C' },
        neon: { DEFAULT: '#34D399', 50: '#ecfdf5', 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399', 500: '#10b981' },
        amber: { glow: '#FBBF24' },
      },
      fontFamily: {
        display: ['Orbitron', 'monospace'],
        body: ['Inter', 'sans-serif'],
      },
      backgroundImage: {
        'gym-gradient': 'linear-gradient(180deg, #101113 0%, #0C0D0F 100%)',
        'card-gradient': 'linear-gradient(180deg, #1A1B1E 0%, #141518 100%)',
        'electric-gradient': 'linear-gradient(90deg, #F0323C, #D92830)',
        'danger-gradient': 'linear-gradient(90deg, #FF7A80, #F0323C)',
      },
      boxShadow: {
        'electric': '0 0 15px rgba(240,50,60,0.25)',
        'neon': '0 0 15px rgba(52,211,153,0.25)',
        'glass': '0 4px 20px rgba(0,0,0,0.5)',
      },
      animation: {
        'pulse-electric': 'pulseElectric 2s ease-in-out infinite',
        'float': 'float 3s ease-in-out infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
        'scan': 'scan 3s linear infinite',
      },
      keyframes: {
        pulseElectric: { '0%,100%': { opacity: '1' }, '50%': { opacity: '0.6' } },
        float: { '0%,100%': { transform: 'translateY(0px)' }, '50%': { transform: 'translateY(-6px)' } },
        glow: { from: { opacity: '0.85' }, to: { opacity: '1' } },
        scan: { '0%': { top: '0%' }, '100%': { top: '100%' } },
      },
      backdropBlur: { xs: '2px' },
    },
  },
  plugins: [],
};
