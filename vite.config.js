const { defineConfig } = require("vite");
const react = require("@vitejs/plugin-react");

module.exports = defineConfig({
  base: "./",
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: "public",
    emptyOutDir: true
  }
});
