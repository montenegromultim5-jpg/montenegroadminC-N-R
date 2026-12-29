import { defineConfig } from "vite";

// Arma dist-pdf/html2pdf.bundle.min.js (un solo archivo que deja window.html2pdf).
// Va antes que el panel: el panel toma de aquí la huella (SRI) y lo copia a dist/vendor/.
export default defineConfig({
  publicDir: false,
  build: {
    target: "es2020",
    outDir: "dist-pdf",
    emptyOutDir: true,
    reportCompressedSize: false,
    lib: { entry: "pdf/entrada.js", formats: ["iife"], name: "generadorPdf", fileName: () => "html2pdf.bundle.min.js" },
    rollupOptions: {
      // canvg solo sirve para meter SVG al PDF con jsPDF; no se usa
      external: ["canvg"],
      // conserva los avisos de licencia (/*! ... */) de html2pdf, jsPDF, html2canvas y DOMPurify
      output: { comments: { legal: true } },
    },
  },
});
