// Qué documento se está imprimiendo (o convirtiendo a PDF). Impresion.svelte lo dibuja en #impresion.
import { tick } from "svelte";
import type { Evento, Nota } from "../lib/dominio/tipos";
import { ES_APP, guardarArchivo, imprimirPagina } from "../lib/app/puente";
import { asegurarCodigo } from "../lib/datos/portal.svelte";

export type VistaContrato = "ambos" | "c1" | "c2";
export type Documento =
  | { tipo: "contrato"; evento: Evento; vista: VistaContrato }
  | { tipo: "nota"; nota: Nota; copias: 1 | 2; papel: "4x6" | "letter" };

class Impresora {
  actual = $state<Documento | null>(null);
}
export const impresora = new Impresora();

function reglaPagina(doc: Documento): string {
  if (doc.tipo === "nota" && doc.papel === "4x6") return "@page { size: 4in 6in portrait; margin: 0; }";
  return doc.tipo === "nota" ? "@page { size: letter portrait; margin: 8mm; }" : "@page { size: letter portrait; margin: 8mm; }";
}

function ponerReglaPagina(doc: Documento) {
  let st = document.getElementById("regla-pagina") as HTMLStyleElement | null;
  if (!st) {
    st = document.createElement("style");
    st.id = "regla-pagina";
    document.head.appendChild(st);
  }
  st.textContent = `@media print { ${reglaPagina(doc)} }`;
}

/** Antes de imprimir, el contrato o la nota recibe su código para el QR del cliente (si no lo tenía). */
function conCodigo(doc: Documento): Documento {
  if (doc.tipo === "contrato" && doc.evento.id && !doc.evento.codigoCliente) {
    const codigo = asegurarCodigo("contrato", doc.evento.id);
    if (codigo) return { ...doc, evento: { ...doc.evento, codigoCliente: codigo } };
  } else if (doc.tipo === "nota" && doc.nota.id && !doc.nota.codigoCliente) {
    const codigo = asegurarCodigo("nota", doc.nota.id);
    if (codigo) return { ...doc, nota: { ...doc.nota, codigoCliente: codigo } };
  }
  return doc;
}

/** Imprime el documento (en la app abre el servicio de impresión de Android, que también guarda PDF). */
export async function imprimir(doc: Documento, titulo: string): Promise<void> {
  doc = conCodigo(doc);
  ponerReglaPagina(doc);
  impresora.actual = doc;
  await tick();
  await new Promise((r) => requestAnimationFrame(() => r(null)));
  imprimirPagina(titulo);
}

let cargaPdf: Promise<unknown> | null = null;
function cargarHtml2pdf(): Promise<unknown> {
  const w = window as unknown as { html2pdf?: unknown };
  if (w.html2pdf) return Promise.resolve(w.html2pdf);
  if (!cargaPdf) {
    cargaPdf = new Promise((ok, mal) => {
      const s = document.createElement("script");
      // En la app va incluida (sin internet); en el navegador se descarga la primera vez
      s.src = ES_APP ? "vendor/html2pdf.bundle.min.js" : "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
      s.onload = () => ok(w.html2pdf);
      s.onerror = () => {
        cargaPdf = null;
        mal(new Error("No se pudo cargar el generador de PDF. Revisa tu conexión o usa Imprimir > Guardar como PDF."));
      };
      document.head.appendChild(s);
    });
  }
  return cargaPdf;
}

/** Descarga el documento como PDF (en la app se guarda en Descargas/Montenegro y se puede compartir). */
export async function descargarPdf(doc: Documento, nombreArchivo: string): Promise<void> {
  const html2pdf = (await cargarHtml2pdf()) as () => {
    set: (o: unknown) => { from: (el: HTMLElement) => { outputPdf: (t: string) => Promise<Blob> } };
  };
  doc = conCodigo(doc);
  impresora.actual = doc;
  await tick();
  const origen = document.getElementById("impresion");
  if (!origen) throw new Error("Falta el área de impresión");
  // #impresion está oculto en pantalla: html2pdf recibe una copia suelta y la dibuja en su propia capa,
  // con el ancho útil de la hoja (199.9 mm en carta, 101.6 mm en la nota de 10x15).
  // scrollX/scrollY en 0: si la pantalla está desplazada, html2canvas dibuja una hoja en blanco.
  const hoja = document.createElement("div");
  hoja.innerHTML = origen.innerHTML;
  const pdf = doc.tipo === "nota"
    ? { margin: 0, jsPDF: { unit: "mm", format: [101.6, 152.4], orientation: "portrait" } }
    : { margin: [8, 8, 8, 8], jsPDF: { unit: "mm", format: "letter", orientation: "portrait" } };
  let blob: Blob;
  try {
    blob = await html2pdf()
      .set({ ...pdf, filename: nombreArchivo, image: { type: "jpeg", quality: 0.98 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false, scrollX: 0, scrollY: 0 }, pagebreak: { mode: ["css", "legacy"] } })
      .from(hoja)
      .outputPdf("blob");
  } catch (e) {
    console.error(e);
    throw new Error("No se pudo crear el PDF. Usa Imprimir y elige Guardar como PDF.");
  } finally {
    // Si html2pdf falla a medio camino deja su capa transparente encima de todo y la pantalla ya no responde
    document.querySelectorAll(".html2pdf__overlay").forEach((n) => n.remove());
  }
  await guardarArchivo(nombreArchivo, blob);
}
