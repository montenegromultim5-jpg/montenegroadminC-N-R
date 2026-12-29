import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { viteSingleFile } from "vite-plugin-singlefile";
import { CSP_PANEL, generadorPdfPropio, politicaDeSeguridad } from "./vite.seguridad.ts";

// La firma de diseño (Hallmark) va en la primera línea del CSS. El minificador quita los comentarios,
// así que se toma de app.css antes de compilarlo y se pone de vuelta al inicio del CSS final,
// antes de que vite-plugin-singlefile lo incruste en dist/index.html.
function selloDeDiseno(): Plugin {
  let sello = "";
  return {
    name: "sello-de-diseno",
    enforce: "pre",
    transform(codigo, id) {
      if (/[\\/]src[\\/]estilos[\\/]app\.css(?:\?|$)/.test(id)) sello = (codigo.match(/^(?:\s*\/\*[\s\S]*?\*\/)+/) || [""])[0].trim();
      return null;
    },
    generateBundle: {
      order: "post",
      handler(_opciones, paquete) {
        if (!sello) return;
        for (const archivo of Object.values(paquete)) {
          if (archivo.type === "asset" && archivo.fileName.endsWith(".css") && typeof archivo.source === "string") {
            archivo.source = `${sello}\n${archivo.source}`;
          }
        }
      },
    },
  };
}

// Compila todo (código, estilos, tipografía y logos) en un único dist/index.html:
// funciona abierto desde el disco, en GitHub Pages y dentro de la APK.
export default defineConfig({
  base: "./",
  plugins: [selloDeDiseno(), svelte(), viteSingleFile({ removeViteModuleLoader: true }), politicaDeSeguridad(CSP_PANEL), generadorPdfPropio()],
  build: {
    target: "es2020",
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    reportCompressedSize: false,
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
