// Notas de venta 10x15 (mismas reglas que la versión anterior).
import { num, redondear } from "./dinero";
import { diasHasta } from "./fechas";
import type { Config, Equipo, EstadoNota, ItemNota, Nota, Renta } from "./tipos";

export const ESTADOS_NOTA: { id: EstadoNota; nombre: string }[] = [
  { id: "pendiente", nombre: "Pendiente" },
  { id: "proceso", nombre: "En proceso" },
  { id: "listo", nombre: "Listo para entregar" },
  { id: "entregado", nombre: "Entregado" },
];

export function nombreEstadoNota(e: string | undefined): string {
  return ESTADOS_NOTA.find((x) => x.id === (e || "pendiente"))?.nombre ?? "Pendiente";
}

export function formatearFolio(n: number | string): string {
  const v = Math.max(1, parseInt(String(n || 1), 10) || 1);
  return String(v).padStart(3, "0");
}

/** Siguiente folio libre: el contador guardado, o el mayor folio usado + 1. */
export function siguienteFolio(config: Config, notas: Nota[]): number {
  if (typeof config.siguienteFolio === "number" && config.siguienteFolio >= 1) return config.siguienteFolio;
  const max = notas.reduce((m, n) => {
    const v = parseInt(n.folio || "0", 10);
    return !Number.isNaN(v) && v > m ? v : m;
  }, 0);
  return max + 1;
}

export function subtotal(items: ItemNota[]): number {
  return redondear(items.reduce((s, it) => s + (num(it.cant) || 1) * num(it.precio), 0));
}

export interface TotalesNota {
  subtotal: number;
  descuento: number;
  total: number;
  anticipo: number;
  saldo: number;
}

export function totalesNota(items: ItemNota[], descuento: unknown, anticipo: unknown): TotalesNota {
  const sub = subtotal(items);
  const desc = Math.max(0, num(descuento));
  const total = Math.max(0, redondear(sub - desc));
  const ant = Math.max(0, num(anticipo));
  return { subtotal: sub, descuento: desc, total, anticipo: ant, saldo: Math.max(0, redondear(total - ant)) };
}

export function aplicarTotales(nota: Nota): void {
  const t = totalesNota(nota.items, nota.descuento, nota.anticipo);
  nota.subtotal = t.subtotal;
  nota.descuento = t.descuento;
  nota.total = t.total;
  nota.anticipo = t.anticipo;
  nota.saldo = t.saldo;
}

const ES_4X6 = /4\s*x\s*6|postal/i;

/**
 * Mayoreo de fotos 4x6 a $8 c/u.
 * "directo": cambia el precio unitario a $8. "descuento": deja el precio y calcula el descuento equivalente.
 * Devuelve el descuento y el motivo a mostrar.
 */
export function mayoreo4x6(items: ItemNota[], modo: "directo" | "descuento"): { descuento: number; motivo: string; piezas: number } {
  let piezas = 0;
  let ahorro = 0;
  for (const it of items) {
    if (!ES_4X6.test(it.desc || "")) continue;
    const c = num(it.cant);
    piezas += c;
    if (modo === "directo") it.precio = 8;
    else {
      if (num(it.precio) === 8) it.precio = 10;
      ahorro += c * Math.max(0, (num(it.precio) || 10) - 8);
    }
  }
  if (piezas === 0) {
    const total = items.reduce((s, i) => s + num(i.cant), 0);
    if (modo === "directo") {
      if (items[0]) items[0].precio = 8;
      return { descuento: 0, motivo: "Precio mayoreo ($8 c/u)", piezas: total };
    }
    return { descuento: total * 2, motivo: `Mayoreo $8 c/u (${total} pzas)`, piezas: total };
  }
  return modo === "directo"
    ? { descuento: 0, motivo: `Precio mayoreo aplicado ($8 c/u en ${piezas} fotos 4x6)`, piezas }
    : { descuento: redondear(ahorro), motivo: `Mayoreo $8 c/u (${piezas} fotos 4x6)`, piezas };
}

export function retrasoNota(nota: Nota, config: Config, hoy = new Date()): { atrasada: boolean; dias: number } {
  const estado = nota.estado || "pendiente";
  if (estado === "entregado") return { atrasada: false, dias: 0 };
  const d = diasHasta(nota.fecha, hoy);
  const dias = d <= 0 ? -d : 0;
  const umbral = num(config.diasAlertaNota) || 5;
  return { atrasada: (estado === "pendiente" || estado === "proceso") && dias >= umbral, dias };
}

/** Renglones de la nota a partir de una renta (equipo con su precio, y extras en renglones editables). */
export function itemsDesdeRenta(renta: Renta, inventario: Equipo[]): ItemNota[] {
  const items: ItemNota[] = [];
  const equipo = renta.equipo || {};
  const precios = renta.preciosEquipo || {};
  const horario = renta.horaInicio && renta.horaFin ? ` (${renta.horaInicio} a ${renta.horaFin} hrs)` : "";
  const entradas = Object.entries(equipo).filter(([, c]) => num(c) > 0);
  const total = num(renta.total);
  const sumaIndividual = entradas.reduce((s, [id, c]) => s + (precios[id] ? num(c) * num(precios[id]) : 0), 0);
  entradas.forEach(([id, c], i) => {
    const nombre = inventario.find((x) => x.id === id)?.nombre || "Equipo Fotográfico/Video";
    const cant = num(c) || 1;
    let precio = 0;
    if (precios[id] !== undefined && num(precios[id]) > 0) precio = num(precios[id]);
    else if (sumaIndividual === 0 && total > 0 && (entradas.length === 1 || i === 0)) precio = Math.round((total / cant) * 100) / 100;
    items.push({ cant, desc: `Renta: ${nombre}${horario}`, precio, origenRentaEqId: id });
  });
  if (renta.extras && renta.extras.trim()) {
    for (const ext of renta.extras.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)) {
      items.push({ cant: 1, desc: `Extra / Accesorio en renta: ${ext}`, precio: 0, origenRentaExtra: true });
    }
  }
  if (items.length === 0) items.push({ cant: 1, desc: `Renta de equipo fotográfico/video${horario}`, precio: total });
  return items;
}

/** Actualiza la nota ligada a una renta, conservando los renglones que se agregaron a mano. */
export function sincronizarNotaDeRenta(nota: Nota, renta: Renta, inventario: Equipo[]): void {
  const manuales = (nota.items || []).filter((it) => !it.origenRentaEqId && !it.origenRentaExtra);
  nota.cliente = renta.cliente || nota.cliente;
  nota.telefono = renta.telefono || nota.telefono;
  nota.fecha = renta.fecha || nota.fecha;
  nota.items = [...itemsDesdeRenta(renta, inventario), ...manuales];
  aplicarTotales(nota);
}

export function ordenarNotas(notas: Nota[]): void {
  notas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.folio).localeCompare(String(a.folio)));
}
