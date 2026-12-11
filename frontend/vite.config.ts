import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Prevent Vite from pre-bundling relayer-sdk so its internal WASM URLs resolve cleanly.
  optimizeDeps: {
    exclude: ["@zama-fhe/relayer-sdk"],
  },
  assetsInclude: ["**/*.wasm"],
});
