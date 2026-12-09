// Extrae, sin reescribir a mano, los textos y catálogos de la versión anterior (index.html v35):
// plantillas de contrato, paquetes, productos, costos de maquila y los logos.
// Uso: node scripts/extraer-de-version-anterior.mjs ../version-anterior.html
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

const origen = process.argv[2];
const html = readFileSync(origen, "utf8");

const ini = html.indexOf("const GDOC_URL_1_DEFAULT");
const fin = html.indexOf("let vistaContratoActiva");
if (ini < 0 || fin < 0) throw new Error("No encontré el bloque de valores predeterminados");
let bloque = html.slice(ini, fin);
// La función de conversión se porta a TypeScript aparte; aquí solo se necesitan los datos
const fnIni = bloque.indexOf("function convertirTextoGoogleDocEnPlantillaDinamica");
const fnFin = bloque.indexOf("const PAQUETES_DEFAULT");
bloque = bloque.slice(0, fnIni) + bloque.slice(fnFin);
const ctx = {};
vm.createContext(ctx);
vm.runInContext(bloque + `
this.datos = { GDOC_URL_1_DEFAULT, GDOC_URL_2_DEFAULT, CONTRATO_1_DEFAULT, CONTRATO_2_DEFAULT,
  PAQUETES_DEFAULT, PRODUCTOS_REMISION_DEFAULT, COSTOS_MAQUILA_DEFAULT };`, ctx);
writeFileSync("src/lib/dominio/predeterminados.json", JSON.stringify(ctx.datos, null, 2) + "\n");

const logo = (clase) => {
  const m = new RegExp(`\\.${clase}\\s*\\{\\s*content:\\s*url\\("data:image/png;base64,([^"]+)"\\)`).exec(html);
  if (!m) throw new Error("No encontré " + clase);
  return Buffer.from(m[1], "base64");
};
// (el logo se recorta después a su tamaño; ver README.md)
if (!process.env.SIN_LOGOS) writeFileSync("src/assets/logo-montenegro.png", logo("logo-montenegro"));
writeFileSync("src/assets/marca-agua.png", logo("wm-montenegro"));
console.log("Listo: predeterminados.json, logo-montenegro.png, marca-agua.png");

// Función que convierte un contrato pegado/extraído de Google Docs en plantilla con etiquetas.
const fIni = html.indexOf("    function convertirTextoGoogleDocEnPlantillaDinamica");
const fFin = html.indexOf("    const PAQUETES_DEFAULT");
let fn = html.slice(fIni, fFin).trimEnd();
fn = fn
  .replace("function convertirTextoGoogleDocEnPlantillaDinamica(textoRaw, numContrato = 1) {",
           "export function convertirTextoGoogleDocEnPlantillaDinamica(textoRaw: string | undefined, numContrato = 1): string {")
  .replace(/^    /gm, "");
writeFileSync("src/lib/dominio/plantilla-google-docs.ts",
  "// Copiada sin cambios de la versión anterior (index.html v35) por scripts/extraer-de-version-anterior.mjs.\n" +
  "// Convierte los huecos ( ) de los contratos de Google Docs en etiquetas [cliente], [fecha_evento], etc.\n" +
  'import { CONTRATO_1_DEFAULT, CONTRATO_2_DEFAULT } from "./predeterminados";\n\n' + fn + "\n");
console.log("Listo: plantilla-google-docs.ts");
