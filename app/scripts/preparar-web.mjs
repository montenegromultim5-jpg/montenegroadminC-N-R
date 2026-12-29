// Copia la página compilada (web/dist/index.html) a www/ para empaquetarla dentro de la app.
// Es el mismo archivo que se publica en GitHub Pages como index.html: una sola página para web y APK.
// Para que la app funcione sin internet, el generador de PDF propio (web/dist/vendor/) va en www/vendor/.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const web = join(raiz, "..", "web");
const www = join(raiz, "www");

const pagina = join(web, "dist", "index.html");
if (!existsSync(pagina)) throw new Error("Falta web/dist/index.html. Compila primero: cd web && npm run build");
// La política de seguridad (CSP) es para la página publicada; dentro de la APK solo corren los archivos de la app
// y Capacitor mete su propio código al abrirla, que la política bloquearía.
const conPolitica = readFileSync(pagina, "utf8");
const html = conPolitica.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, "");
if (!html.includes("vendor/html2pdf.bundle.min.js")) throw new Error("La página no trae la ruta local de html2pdf");
if (html.includes("Content-Security-Policy")) throw new Error("No se pudo quitar la política de seguridad para la APK");

rmSync(www, { recursive: true, force: true });
mkdirSync(join(www, "vendor"), { recursive: true });
writeFileSync(join(www, "index.html"), html);
copyFileSync(join(web, "dist", "vendor", "html2pdf.bundle.min.js"), join(www, "vendor", "html2pdf.bundle.min.js"));

const version = "v" + JSON.parse(readFileSync(join(web, "package.json"), "utf8")).version;
writeFileSync(join(www, "version.txt"), version);
console.log(`Página ${version} copiada a www/ (con html2pdf local).`);
