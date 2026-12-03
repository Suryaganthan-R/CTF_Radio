/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        void: '#05030A', ink: '#0B0814', surface: '#120E1F', raised: '#1A1430', line: '#2A2146',
        neon: { purple: '#A855F7', violet: '#7C3AED', blue: '#38BDF8', green: '#39FF88', lime: '#C6FF3D', pink: '#F472B6', red: '#FF4D6D', amber: '#FBBF24' },
        mute: '#8B84A8', soft: '#C9C3E0',
      },
      fontFamily: { display: ['Orbitron_700Bold'], head: ['Rajdhani_700Bold'], body: ['Inter_400Regular'], semibold: ['Inter_600SemiBold'], mono: ['JetBrainsMono_500Medium'] },
    },
  },
  plugins: [],
};
