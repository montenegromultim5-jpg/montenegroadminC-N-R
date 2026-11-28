// Copia la página (../index.html) a www/ para empaquetarla dentro de la app.
// Es el mismo archivo que se publica en GitHub Pages: una sola página para web y APK.
// Para que la app funcione sin internet, la librería de PDF se incluye dentro de la APK.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const www = join(raiz, "www");
mkdirSync(join(www, "vendor"), { recursive: true });

let html = readFileSync(join(raiz, "..", "index.html"), "utf8");
const cdnPdf = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
if (!html.includes(cdnPdf)) throw new Error("No encontré la librería html2pdf en index.html");
html = html.replace(cdnPdf, "vendor/html2pdf.bundle.min.js");
writeFileSync(join(www, "index.html"), html);
copyFileSync(join(raiz, "node_modules", "html2pdf.js", "dist", "html2pdf.bundle.min.js"), join(www, "vendor", "html2pdf.bundle.min.js"));

const version = (html.match(/class="version-badge">(v\d+)</) || [])[1] || "v?";
writeFileSync(join(raiz, "www", "version.txt"), version);
console.log(`Página ${version} copiada a www/ (con html2pdf local).`);
