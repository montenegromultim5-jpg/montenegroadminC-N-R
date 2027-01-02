// Publica la APK recién compilada para que la app se actualice sola:
//   ../descargas/Montenegro-<versión>.apk  (se borran las anteriores)
//   ../actualizacion.json                  (lo que la app revisa: versión, compilación, huella y novedades)
// Se corre después de construir-apk.sh; GitHub Pages lo sirve en cuanto se publica en main.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const raiz = join(app, "..");
const ultima = JSON.parse(readFileSync(join(app, "salida", "ultima.json"), "utf8"));
const origen = join(app, ultima.apk);
if (!existsSync(origen)) throw new Error("No existe " + origen + " (corre antes construir-apk.sh)");

const version = String(ultima.version).replace(/^v/, "");
const nombre = `Montenegro-v${version}.apk`;
const carpeta = join(raiz, "descargas");
mkdirSync(carpeta, { recursive: true });
for (const f of readdirSync(carpeta)) if (f.endsWith(".apk") && f !== nombre) rmSync(join(carpeta, f));
copyFileSync(origen, join(carpeta, nombre));

const bytes = readFileSync(join(carpeta, nombre));
const novedades = JSON.parse(readFileSync(join(app, "novedades.json"), "utf8"))[version] || [];
if (!novedades.length) console.warn(`Aviso: app/novedades.json no tiene novedades para ${version}`);
const info = {
  version,
  versionCode: Number(ultima.versionCode),
  fecha: ultima.fecha,
  apk: `descargas/${nombre}`,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  tamano: statSync(join(carpeta, nombre)).size,
  novedades,
};
writeFileSync(join(raiz, "actualizacion.json"), JSON.stringify(info, null, 2) + "\n");
console.log(`Publicada ${info.apk} (compilación ${info.versionCode}, ${(info.tamano / 1048576).toFixed(1)} MB)`);
