import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { viteSingleFile } from "vite-plugin-singlefile";
import { CSP_ESTATUS, politicaDeSeguridad } from "./vite.seguridad.ts";

// Página de estatus para clientes: un solo archivo (dist-estatus/estatus.html) que se publica
// en GitHub Pages como estatus/index.html, junto al panel.
export default defineConfig({
  base: "./",
  plugins: [svelte(), viteSingleFile({ removeViteModuleLoader: true }), politicaDeSeguridad(CSP_ESTATUS)],
  build: {
    target: "es2020",
    outDir: "dist-estatus",
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    reportCompressedSize: false,
    rollupOptions: { input: "estatus.html" },
  },
});
