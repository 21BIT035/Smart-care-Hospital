export default {
  plugins: {
    tailwindcss: { content: ['./frontend/src/**/*.{js,jsx}'], corePlugins: { preflight: false } },
    autoprefixer: {},
  },
};
