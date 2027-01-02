/// <reference types="node" />
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";

// Política de seguridad del contenido (CSP) para las páginas que se publican en GitHub Pages.
// GitHub Pages no deja poner encabezados, así que va como <meta> al inicio de <head>.
// El navegador solo ejecuta los scripts cuya huella (sha256) está en la lista: si alguien lograra meter
// otro script en la página, no correría. Y la página solo puede hablar con Firebase, el acceso de Google
// y Google Docs, así que no podría mandar tus datos a otro lado. Los únicos scripts de fuera son el generador de PDF
// propio publicado en tu GitHub Pages (y ese además lleva huella).
// Se calcula al final, después de que vite-plugin-singlefile incrusta todo en el HTML (por eso va después en la lista).
// La APK la quita (app/scripts/preparar-web.mjs): ahí la página carga solo sus propios archivos y
// Capacitor necesita inyectar su puente.

export const CSP_PANEL: Record<string, string> = {
  "default-src": "'self'",
  "script-src": "'self' https://montenegromultim5-jpg.github.io",
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data: blob:",
  "font-src": "'self' data:",
  "connect-src":
    "'self' data: blob: https://*.firebaseio.com https://*.firebasedatabase.app https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://docs.google.com https://*.googleusercontent.com https://montenegromultim5-jpg.github.io",
  "object-src": "'none'",
  "base-uri": "'none'",
  "form-action": "'none'",
};

export const CSP_ESTATUS: Record<string, string> = {
  "default-src": "'self'",
  "script-src": "'self'",
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data:",
  "font-src": "'self' data:",
  "connect-src": "https://*.firebaseio.com https://*.firebasedatabase.app",
  "object-src": "'none'",
  "base-uri": "'none'",
  "form-action": "'none'",
};

/** Huellas sha256 de los <script> incrustados (los que no tienen src). */
export function huellasDeScripts(html: string): string[] {
  const huellas: string[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc\s*=/.test(m[1])) continue;
    huellas.push(`'sha256-${createHash("sha256").update(m[2], "utf8").digest("base64")}'`);
  }
  return huellas;
}

export function conPolitica(html: string, directivas: Record<string, string>): string {
  const d = { ...directivas, "script-src": [directivas["script-src"], ...huellasDeScripts(html)].join(" ") };
  const csp = Object.entries(d)
    .map(([k, v]) => `${k} ${v}`)
    .join("; ");
  const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}" />`;
  // después de <meta charset> (el navegador lo quiere en los primeros bytes) y antes de cualquier script
  const charset = html.match(/<meta charset="[^"]*"\s*\/?>/);
  if (charset && charset.index !== undefined && charset.index < html.indexOf("<script")) return html.replace(charset[0], `${charset[0]}\n    ${meta}`);
  if (!/<head>/.test(html)) throw new Error("No encontré <head> para poner la política de seguridad");
  return html.replace("<head>", `<head>\n    ${meta}`);
}

export function politicaDeSeguridad(directivas: Record<string, string>): Plugin {
  return {
    name: "politica-de-seguridad",
    enforce: "post",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_opciones, paquete) {
        for (const archivo of Object.values(paquete)) {
          if (archivo.type === "asset" && archivo.fileName.endsWith(".html")) {
            archivo.source = conPolitica(String(archivo.source), directivas);
          }
        }
      },
    },
  };
}

/** Generador de PDF armado con vite.pdf.config.ts (se compila antes que el panel). */
const PDF_ARMADO = resolve("dist-pdf/html2pdf.bundle.min.js");

/**
 * Copia el generador de PDF propio a dist/vendor/ para publicarlo junto a la página (ya no se usa cdnjs),
 * y le pasa al código su huella (SRI): si la página se abre desde un archivo suelto y lo baja de GitHub Pages,
 * el navegador lo rechaza si no es exactamente este archivo.
 */
export function generadorPdfPropio(): Plugin {
  let salida = "dist";
  return {
    name: "generador-pdf-propio",
    apply: "build",
    config() {
      if (!existsSync(PDF_ARMADO)) throw new Error("Falta dist-pdf/html2pdf.bundle.min.js: corre primero  vite build -c vite.pdf.config.ts  (npm run build lo hace)");
      const huella = "sha384-" + createHash("sha384").update(readFileSync(PDF_ARMADO)).digest("base64");
      return { define: { __PDF_HUELLA__: JSON.stringify(huella) } };
    },
    configResolved(c) {
      salida = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      mkdirSync(join(salida, "vendor"), { recursive: true });
      copyFileSync(PDF_ARMADO, join(salida, "vendor", "html2pdf.bundle.min.js"));
    },
  };
}
