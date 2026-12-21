import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import path from "path"
import { fileURLToPath } from "url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appJs = path.resolve(__dirname, "app/javascript")

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": appJs,
      components: path.resolve(appJs, "components"),
      hooks: path.resolve(appJs, "hooks"),
      stores: path.resolve(appJs, "stores"),
      lib: path.resolve(appJs, "lib"),
      utils: path.resolve(appJs, "utils"),
      "@rails/actioncable": path.resolve(__dirname, "src/shims/actioncable.ts"),
      "@rails/activestorage": path.resolve(__dirname, "src/shims/activestorage.ts"),
      "@react-google-maps/api": path.resolve(__dirname, "src/shims/google-maps.tsx"),
      "dante3/package/esm": path.resolve(__dirname, "src/shims/dante3.tsx"),
      dante3: path.resolve(__dirname, "src/shims/dante3.tsx"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
  },
})
