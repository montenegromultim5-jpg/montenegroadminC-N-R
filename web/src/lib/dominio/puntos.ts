// Puntos de "lo que incluye el paquete" (copiado de la versión anterior, mismas reglas).
// Formato guardado: "1. [FOTO] Cobertura fotográfica por 6 horas\n2. [VIDEO] Video editado".
import type { CategoriaPunto } from "./tipos";

export interface Punto {
  cat: CategoriaPunto;
  texto: string;
}

export function detectarCategoriaPunto(texto: string): CategoriaPunto {
  const t = (texto || "").toLowerCase();
  if (t.startsWith("[foto]") || t.startsWith("foto:")) return "FOTO";
  if (t.startsWith("[video]") || t.startsWith("video:")) return "VIDEO";
  if (
    /(video|dron|usb|dvd|musicaliz|pel[ií]cula|filmaci|audio|edici[oó]n de video|tomas a[eé]reas)/i.test(t) &&
    !/(fotograf[ií]a|fotos|enmarcada|cuadro)/i.test(t)
  ) {
    return "VIDEO";
  }
  return "FOTO";
}

/** Quita solo la numeración de lista ("1. ", "2) ", "Punto 1: "), nunca cantidades como "100 fotografías". */
export function quitarNumeracionLista(texto: string): string {
  return (texto || "")
    .replace(/^\s*punto\s*\d+\s*[\.)\-:]?\s+/i, "")
    .replace(/^\s*\d{1,2}\s*[\.):]\s+/, "")
    .replace(/^\s*[•\*]\s+/, "")
    .trim();
}

export function limpiarPrefijosPunto(texto: string): string {
  return quitarNumeracionLista(texto)
    .replace(/^\s*\[(?:foto|video)\]\s*/i, "")
    .replace(/^\s*(?:foto|video)\s*:\s*/i, "")
    .replace(/^\s*[•\*]\s+/, "")
    .trim();
}

function partir(texto: string): string[] {
  const limpio = texto.trim();
  return limpio.includes("\n") ? limpio.split(/\r?\n/) : limpio.split(/[,;•]+/);
}

/** Solo los renglones que llevan [FOTO] o [VIDEO]; ignora encabezados de .txt (PAQUETE:, HORAS:...). */
export function extraerPuntosSoloConEtiqueta(textoRaw: string): { puntos: Punto[]; omitidos: string[] } {
  const puntos: Punto[] = [];
  const omitidos: string[] = [];
  if (!textoRaw || !textoRaw.trim()) return { puntos, omitidos };
  for (const raw of partir(textoRaw)) {
    const linea = raw.trim();
    if (!linea) continue;
    if (/^(?:PAQUETE|HORAS|PRECIO|INVERSI[OÓ]N|GANANCIA\s+LIBRE|INCLUYE)\s*:/i.test(linea) || /^-{5,}$/.test(linea)) continue;
    const sinNum = linea
      .replace(/^\s*punto\s*\d+\s*[\.)\-:]?\s+/i, "")
      .replace(/^\s*\d{1,2}\s*[\.):]\s+/, "")
      .replace(/^\s*[•\*]\s+/, "")
      .trim();
    if (!sinNum) continue;
    const tag = sinNum.match(/\[(foto|video)\]/i);
    if (!tag) {
      omitidos.push(sinNum);
      continue;
    }
    const cat: CategoriaPunto = tag[1].toUpperCase() === "VIDEO" ? "VIDEO" : "FOTO";
    const texto = sinNum.replace(/\[(?:foto|video)\]\s*/gi, "").replace(/^\s*[\-:]\s*/, "").trim();
    if (texto) puntos.push({ cat, texto });
    else omitidos.push(sinNum);
  }
  return { puntos, omitidos };
}

export function extraerPuntosDeTexto(textoRaw: string | undefined): Punto[] {
  if (!textoRaw || !textoRaw.trim()) return [];
  if (/\[(?:foto|video)\]/i.test(textoRaw)) return extraerPuntosSoloConEtiqueta(textoRaw).puntos;
  const resultado: Punto[] = [];
  for (const raw of partir(textoRaw)) {
    const sinNum = quitarNumeracionLista(raw);
    if (!sinNum) continue;
    const cat = detectarCategoriaPunto(sinNum);
    const texto = limpiarPrefijosPunto(sinNum);
    if (texto) resultado.push({ cat, texto });
  }
  return resultado;
}

export function textoDesdePuntos(puntos: Punto[]): string {
  return puntos.map((p, i) => `${i + 1}. [${p.cat || "FOTO"}] ${p.texto}`).join("\n");
}

/** Puntos sugeridos cuando el contrato no tiene ninguno (igual que la versión anterior). */
export function puntosSugeridos(horas: number | string): Punto[] {
  return [
    { cat: "FOTO", texto: `Cobertura fotográfica por ${horas} horas` },
    { cat: "FOTO", texto: "100 fotografías impresas tamaño 4x6 pulgadas" },
    { cat: "FOTO", texto: "1 fotografía ampliada y enmarcada 16x20 pulgadas" },
    { cat: "VIDEO", texto: `Servicio de video por ${horas} horas de cobertura` },
    { cat: "VIDEO", texto: "Video profesional editado y musicalizado" },
    { cat: "VIDEO", texto: "1 estuche especial con memoria USB de 64GB" },
  ];
}
