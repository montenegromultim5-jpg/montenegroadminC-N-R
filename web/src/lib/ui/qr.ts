// Código QR como imagen (PNG en data URL): sale igual en pantalla, al imprimir y en el PDF (html2canvas).
import { encode } from "uqr";

const cache = new Map<string, string>();

/** Dibuja el QR con cuadros de `modulo` px y un margen blanco de 2 módulos. */
export function qrImagen(texto: string, modulo = 10): string {
  const llave = modulo + "|" + texto;
  const guardado = cache.get(llave);
  if (guardado) return guardado;
  const qr = encode(texto, { ecc: "M", border: 2 });
  let url = "";
  try {
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = qr.size * modulo;
    const ctx = lienzo.getContext("2d");
    if (!ctx) throw new Error("sin lienzo");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.fillStyle = "#0d1a2c";
    qr.data.forEach((fila, y) => fila.forEach((negro, x) => negro && ctx.fillRect(x * modulo, y * modulo, modulo, modulo)));
    url = lienzo.toDataURL("image/png");
  } catch {
    url = qrSvg(texto);
  }
  cache.set(llave, url);
  return url;
}

/** Respaldo en SVG por si el navegador no deja usar canvas. */
export function qrSvg(texto: string): string {
  const qr = encode(texto, { ecc: "M", border: 2 });
  let d = "";
  qr.data.forEach((fila, y) => fila.forEach((negro, x) => negro && (d += `M${x} ${y}h1v1h-1z`)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qr.size} ${qr.size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="${d}" fill="#0d1a2c"/></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
