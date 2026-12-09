// Costos de producción (maquila): calculadora, historial y marcos con foto.
import { num, redondear } from "./dinero";
import type { InsumoMaquila, ItemCalculadora } from "./tipos";

export const TIPOS_INSUMO = [
  { id: "FOTO", nombre: "Impresión de fotos" },
  { id: "MARCO", nombre: "Marcos y ampliaciones" },
  { id: "BASICO", nombre: "Materiales y básicos" },
  { id: "EMPLEADO", nombre: "Pago a empleados" },
] as const;

export function totalInversion(items: ItemCalculadora[]): number {
  return redondear(items.reduce((s, it) => s + (num(it.cant) || 1) * num(it.costo), 0));
}

function buscarCosto(catalogo: InsumoMaquila[], regex: RegExp, nombre: string, costo: number): ItemCalculadora & { cant: number } {
  const e = catalogo.find((m) => regex.test(m.nombre || ""));
  return { cant: 1, desc: e ? e.nombre : nombre, costo: e ? num(e.costo) || costo : costo };
}

/** Insumos a partir de lo que incluye un paquete o contrato (mismas reglas que la versión anterior). */
export function insumosDesdeTexto(texto: string, catalogo: InsumoMaquila[]): ItemCalculadora[] {
  const t = texto || "";
  const items: ItemCalculadora[] = [];
  const f4x6 = t.match(/(\d+)\s*fotograf[ií]as?.*?(4\s*x\s*6|postal)/i);
  const f6x8 = t.match(/(\d+)\s*fotograf[ií]as?.*?(6\s*x\s*8)/i);
  if (f4x6) items.push({ ...buscarCosto(catalogo, /4\s*x\s*6/i, "Fotografía impresa 4x6 (Maquila)", 2.5), cant: Number(f4x6[1]) || 100 });
  else if (f6x8) items.push({ ...buscarCosto(catalogo, /6\s*x\s*8/i, "Fotografía impresa 6x8 (Maquila)", 6), cant: Number(f6x8[1]) || 100 });
  if (/11\s*x\s*14/i.test(t)) items.push(buscarCosto(catalogo, /11\s*x\s*14/i, "Ampliación + Marco 11x14 completo (Maquila)", 220));
  if (/16\s*x\s*20/i.test(t)) items.push(buscarCosto(catalogo, /16\s*x\s*20/i, "Ampliación + Marco 16x20 completo (Maquila)", 420));
  if (/20\s*x\s*24/i.test(t)) items.push(buscarCosto(catalogo, /20\s*x\s*24/i, "Ampliación + Marco 20x24 completo (Maquila)", 680));
  if (/usb/i.test(t)) items.push(buscarCosto(catalogo, /usb/i, "Memoria USB 64GB (Costo proveedor)", 95));
  if (/estuche/i.test(t)) items.push(buscarCosto(catalogo, /estuche/i, "Estuche para USB / Fotografías (Maquila)", 140));
  const dvd = t.match(/(\d+)\s*dvds?/i);
  if (dvd || /dvd/i.test(t)) items.push({ ...buscarCosto(catalogo, /dvd/i, "DVD impreso con estuche (Maquila)", 18), cant: dvd ? Number(dvd[1]) || 1 : 1 });
  return items;
}

/** Reduce una foto a JPEG de máximo 420 px (como la versión anterior) para guardarla en los datos. */
export function comprimirFoto(archivo: File, maxLado = 420, calidad = 0.74): Promise<string> {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onerror = () => mal(lector.error);
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => mal(new Error("No se pudo leer la imagen"));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > h && w > maxLado) {
          h = Math.round((h * maxLado) / w);
          w = maxLado;
        } else if (h >= w && h > maxLado) {
          w = Math.round((w * maxLado) / h);
          h = maxLado;
        }
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) return mal(new Error("Sin canvas"));
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        ok(c.toDataURL("image/jpeg", calidad));
      };
      img.src = String(lector.result);
    };
    lector.readAsDataURL(archivo);
  });
}
