import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative base, so the build works from any folder on any static host.
export default defineConfig({ base: "./", plugins: [react()], build: { chunkSizeWarningLimit: 1500 } });
