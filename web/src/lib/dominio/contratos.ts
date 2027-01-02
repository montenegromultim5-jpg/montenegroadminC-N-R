// Reglas de contratos (mismas que la versión anterior): pagos, saldo, recargos por atraso,
// inversión, horario y disponibilidad de equipo.
import { num, redondear } from "./dinero";
import { diasHasta, duracionHoras, fechaLocalISO } from "./fechas";
import { nuevoId } from "./texto";
import type { Abono, Bloque, Config, Equipo, Estado, EstadoMaterial, Evento, Paquete } from "./tipos";

export const ETAPAS: { id: EstadoMaterial; nombre: string; corto: string; detalle: string }[] = [
  { id: "pendiente", nombre: "Por iniciar", corto: "Por iniciar", detalle: "Evento por cubrir o material sin empezar" },
  { id: "proceso", nombre: "En edición", corto: "Edición", detalle: "Retoque, color y revelado" },
  { id: "seleccion", nombre: "Selección de fotos", corto: "Selección", detalle: "Galería con el cliente o en maquila" },
  { id: "listo", nombre: "Listo para entregar", corto: "Listo", detalle: "Material terminado, falta la cita" },
  { id: "entregado", nombre: "Entregado", corto: "Entregado", detalle: "El cliente ya recibió su material" },
];

export function etapa(ev: Pick<Evento, "estadoMaterial">) {
  return ETAPAS.find((e) => e.id === (ev.estadoMaterial || "pendiente")) ?? ETAPAS[0];
}

/** Pagos del contrato; si solo tiene "anticipo" (registros viejos) se toma como primer pago. */
export function pagosDe(ev: Evento): Abono[] {
  if (Array.isArray(ev.abonos) && ev.abonos.length > 0) return ev.abonos;
  const a = num(ev.anticipo);
  return a > 0 ? [{ fecha: ev.fechaCotizacion || ev.fecha, monto: a, nota: "1er Anticipo" }] : [];
}

export function totalAbonado(ev: Evento): number {
  return redondear(pagosDe(ev).reduce((s, a) => s + num(a.monto), 0));
}

export function saldoBase(ev: Evento): number {
  return Math.max(0, redondear(num(ev.total) - totalAbonado(ev)));
}

/** Actualiza los campos de resumen que también lee la versión anterior. */
export function recalcularTotales(ev: Evento): void {
  const pagos = pagosDe(ev);
  ev.totalAbonado = totalAbonado(ev);
  ev.anticipo = pagos[0] ? num(pagos[0].monto) : 0;
  ev.saldo = saldoBase(ev);
}

/** Si el contrato solo tenía "anticipo", lo convierte en el primer abono antes de agregar otro. */
function materializarAbonos(ev: Evento): Abono[] {
  if (!Array.isArray(ev.abonos) || ev.abonos.length === 0) {
    ev.abonos = [];
    const a = num(ev.anticipo);
    if (a > 0) ev.abonos.push({ id: nuevoId("ab_init"), fecha: ev.fechaCotizacion || ev.fecha, monto: a, nota: "1er Anticipo" });
  }
  return ev.abonos;
}

/** Nota con la que el formulario registra el anticipo (la misma que usaba la versión anterior). */
export const NOTA_ANTICIPO = "1er Anticipo (Al firmar contrato)";

/**
 * El anticipo es el primer pago cuando se llama así («1er Anticipo…», «Anticipo / Pagos previos»).
 * Si el primer pago es un abono o la liquidación, el contrato no tiene anticipo.
 */
export function anticipoDe(ev: Evento): { tiene: boolean; monto: number; otros: number } {
  const pagos = pagosDe(ev);
  const tiene = pagos.length > 0 && /anticipo/i.test(pagos[0].nota || "");
  return {
    tiene,
    monto: tiene ? num(pagos[0].monto) : 0,
    otros: redondear(pagos.slice(tiene ? 1 : 0).reduce((s, a) => s + num(a.monto), 0)),
  };
}

/** Pone, cambia o quita (con 0) el anticipo sin tocar los demás pagos. */
export function fijarAnticipo(ev: Evento, monto: unknown, fecha = ev.fechaCotizacion || fechaLocalISO()): void {
  const { tiene } = anticipoDe(ev);
  const pagos = pagosDe(ev).map((a) => ({ ...a }));
  const m = redondear(Math.max(0, num(monto)));
  if (tiene) {
    if (m > 0) pagos[0] = { ...pagos[0], id: pagos[0].id || nuevoId("ab_init"), monto: m };
    else pagos.shift();
  } else if (m > 0) {
    pagos.unshift({ id: nuevoId("ab"), fecha, monto: m, nota: NOTA_ANTICIPO });
  }
  ev.abonos = pagos;
  if (!pagos.length) ev.anticipo = 0;
  recalcularTotales(ev);
}

export function agregarAbono(ev: Evento, pago: { monto: number; fecha?: string; nota?: string }): Abono {
  const abonos = materializarAbonos(ev);
  const nuevo: Abono = {
    id: nuevoId("ab"),
    fecha: pago.fecha || fechaLocalISO(),
    monto: num(pago.monto),
    nota: pago.nota?.trim() || `Abono #${abonos.length + 1}`,
  };
  abonos.push(nuevo);
  recalcularTotales(ev);
  return nuevo;
}

export function liquidar(ev: Evento, fecha = fechaLocalISO()): number {
  const resta = saldoBase(ev);
  if (resta > 0) {
    materializarAbonos(ev).push({ id: nuevoId("ab_liq"), fecha, monto: resta, nota: "Liquidación final" });
  }
  recalcularTotales(ev);
  return resta;
}

export function eliminarAbono(ev: Evento, indice: number): void {
  const abonos = materializarAbonos(ev);
  abonos.splice(indice, 1);
  recalcularTotales(ev);
}

export interface EstadoDeuda {
  deudaBase: number;
  totalAbonado: number;
  numSanciones: number;
  montoPorSancion: number;
  recargo: number;
  totalConRecargo: number;
  moroso3Meses: boolean;
  /** Días desde el evento (para avisar del material atrasado) */
  diasPasados: number;
  /** Día desde el que corren los recargos: cuando el material quedó listo. Vacío si todavía no está listo. */
  inicioRecargos: string;
  /** Días desde que el material quedó listo */
  diasDesdeListo: number;
  /** Los recargos los fijaste a mano con "Agregar uno" o "Quitar uno" */
  recargosManuales: boolean;
}

/** Cada cuántos días sin liquidar se suma un recargo del 10%. */
export const DIAS_POR_RECARGO = 30;

/** Desde cuándo corren los recargos: el día en que marcaste el material como listo.
 *  Los contratos que ya estaban en "Listo" antes de guardar ese día cuentan desde el evento, como antes. */
export function inicioRecargos(ev: Pick<Evento, "estadoMaterial" | "fechaListo" | "fecha">): string {
  if (ev.estadoMaterial !== "listo") return "";
  return ev.fechaListo || ev.fecha || "";
}

/** Recargo del 10% por cada 30 días sin liquidar desde que el material está listo (o el número que se haya fijado a mano). */
export function estadoDeuda(ev: Evento, hoy = new Date()): EstadoDeuda {
  const pagado = totalAbonado(ev);
  const deudaBase = Math.max(0, redondear(num(ev.total) - pagado));
  const d = diasHasta(ev.fecha, hoy);
  const diasPasados = d < 0 ? -d : 0;
  const inicio = inicioRecargos(ev);
  const desde = inicio ? diasHasta(inicio, hoy) : 0;
  const diasDesdeListo = desde < 0 ? -desde : 0;
  const recargosManuales = typeof ev.sancionesAplicadas === "number";
  if (deudaBase <= 0 || ev.estadoMaterial === "entregado") {
    return { deudaBase: 0, totalAbonado: pagado, numSanciones: 0, montoPorSancion: 0, recargo: 0, totalConRecargo: 0, moroso3Meses: false, diasPasados, inicioRecargos: inicio, diasDesdeListo, recargosManuales };
  }
  const numSanciones = recargosManuales ? (ev.sancionesAplicadas as number) : Math.floor(diasDesdeListo / DIAS_POR_RECARGO);
  const montoPorSancion = Math.round(deudaBase * 0.1);
  const recargo = montoPorSancion * numSanciones;
  return {
    deudaBase,
    totalAbonado: pagado,
    numSanciones,
    montoPorSancion,
    recargo,
    totalConRecargo: deudaBase + recargo,
    moroso3Meses: numSanciones >= 3 || ev.marcadoNoPagado3M === true,
    diasPasados,
    inicioRecargos: inicio,
    diasDesdeListo,
    recargosManuales,
  };
}

/** Al cambiar de etapa: al marcar "Listo" se guarda el día (si no lo tenía); al regresar a una etapa anterior se borra. */
export function aplicarEtapa(ev: Evento, nueva: EstadoMaterial, hoy = fechaLocalISO()): void {
  ev.estadoMaterial = nueva;
  if (nueva === "listo") {
    if (!ev.fechaListo) ev.fechaListo = hoy;
  } else if (nueva === "entregado") {
    ev.fechaEntregado = hoy;
  } else {
    delete ev.fechaListo;
  }
}

export function ajustarSanciones(ev: Evento, delta: number, hoy = new Date()): number {
  const n = Math.max(0, estadoDeuda(ev, hoy).numSanciones + delta);
  ev.sancionesAplicadas = n;
  ev.marcadoNoPagado3M = n >= 3;
  return n;
}

/** Contrato "atrasado": material sin terminar después de N días del evento, o con recargos. */
export function retraso(ev: Evento, config: Config, hoy = new Date()): { atrasado: boolean; diasPasados: number } {
  const estado = ev.estadoMaterial || "pendiente";
  if (estado === "entregado") return { atrasado: false, diasPasados: 0 };
  const deuda = estadoDeuda(ev, hoy);
  const umbral = num(config.diasAlertaContrato) || 12;
  const atrasado = ((estado === "pendiente" || estado === "proceso") && deuda.diasPasados >= umbral) || deuda.numSanciones >= 1;
  return { atrasado, diasPasados: deuda.diasPasados };
}

export function inversionBase(config: Config): number {
  const v = Number(config?.inversionBasePaquete);
  return !Number.isNaN(v) && v >= 0 ? v : 1000;
}

export function inversionDePaquete(p: Paquete | undefined, config: Config): number {
  if (!p) return inversionBase(config);
  if (p.inversion !== undefined && p.inversion !== null && (p.inversion as unknown) !== "") return Math.max(0, num(p.inversion));
  return num(p.precio) > 0 ? inversionBase(config) : 0;
}

/** Lo que cuesta producir el contrato (para calcular lo que queda libre). */
export function inversionEfectiva(ev: Evento, paquetes: Paquete[], config: Config): number {
  const guardada = Number(ev.inversionPaquete);
  if (!Number.isNaN(guardada) && guardada > 0) return guardada;
  if (ev.inversionManualCero === true) return 0;
  const p = paquetes.find((x) => x.id === ev.paqueteId || x.nombre === ev.paqueteNombre);
  if (p) return inversionDePaquete(p, config);
  return num(ev.total) > 0 ? inversionBase(config) : 0;
}

export function ordenarEventos(eventos: Evento[]): void {
  eventos.sort((a, b) => {
    if (a.fecha !== b.fecha) return String(a.fecha).localeCompare(String(b.fecha));
    const ha = a.bloques?.[0]?.inicio || "99:99";
    const hb = b.bloques?.[0]?.inicio || "99:99";
    return ha.localeCompare(hb);
  });
}

export interface TextosHorario {
  horarioCeremonia: string;
  horarioRecepcion: string;
  bloquesTexto: string;
}

export function textosHorario(modo: string | undefined, bloques: Bloque[] | undefined, horasTotales: number | string | undefined): TextosHorario {
  const hrs = horasTotales || "___";
  if (modo === "pendiente") {
    return {
      horarioCeremonia: "PENDIENTE POR CONFIRMAR",
      horarioRecepcion: "PENDIENTE POR CONFIRMAR",
      bloquesTexto: `• Bloque 1 (Ceremonia / Misa): de __________ a __________ hrs  |  • Bloque 2 (Recepción / Salón): de __________ a __________ hrs (Horarios por confirmar — Total: ${hrs} hrs)`,
    };
  }
  if (modo === "vacio") {
    return {
      horarioCeremonia: "de ________ a ________ hrs",
      horarioRecepcion: "de ________ a ________ hrs",
      bloquesTexto: `• Bloque 1 (Ceremonia / Misa): de ____________ a ____________ hrs   |   • Bloque 2 (Recepción / Salón): de ____________ a ____________ hrs (Total estipulado: ${hrs} hrs)`,
    };
  }
  const lista = bloques || [];
  const h = (v?: string) => (v && v.trim() ? v : "________");
  const b1 = lista[0];
  const b2 = lista[1];
  const horarioCeremonia = b1 ? `${h(b1.inicio)} a ${h(b1.fin)} hrs` : "de ________ a ________ hrs";
  const horarioRecepcion = b2 ? `${h(b2.inicio)} a ${h(b2.fin)} hrs` : b1 ? horarioCeremonia : "de ________ a ________ hrs";
  const lineas = lista.map((b, i) => {
    const dur = b.inicio && b.fin ? ` (${duracionHoras(b.inicio, b.fin)} hrs)` : " (Hora por confirmar)";
    return `• ${b.nombre || "Bloque " + (i + 1)}: de ${h(b.inicio)} a ${h(b.fin)} hrs${dur}`;
  });
  return { horarioCeremonia, horarioRecepcion, bloquesTexto: lineas.join("   |   ") };
}

export function horasEnBloques(bloques: Bloque[] | undefined): number {
  return Math.round((bloques || []).reduce((s, b) => s + duracionHoras(b.inicio, b.fin), 0) * 10) / 10;
}

export interface Disponible extends Equipo {
  usadoEventos: number;
  usadoRentas: number;
  disponible: number;
}

/** Equipo libre en una fecha, descontando contratos y rentas de ese mismo día. */
export function disponibilidad(estado: Pick<Estado, "inventario" | "eventos" | "rentas">, fecha: string, ignorarEventoId = "", ignorarRentaId = ""): Record<string, Disponible> {
  const r: Record<string, Disponible> = {};
  for (const it of estado.inventario) r[it.id] = { ...it, usadoEventos: 0, usadoRentas: 0, disponible: num(it.total) };
  if (!fecha) return r;
  for (const ev of estado.eventos) {
    if (ev.fecha !== fecha || ev.id === ignorarEventoId || !ev.equipo) continue;
    for (const [id, c] of Object.entries(ev.equipo)) if (r[id]) r[id].usadoEventos += num(c);
  }
  for (const re of estado.rentas) {
    if (re.fecha !== fecha || re.id === ignorarRentaId || !re.equipo) continue;
    for (const [id, c] of Object.entries(re.equipo)) if (r[id]) r[id].usadoRentas += num(c);
  }
  for (const v of Object.values(r)) v.disponible = Math.max(0, num(v.total) - v.usadoEventos - v.usadoRentas);
  return r;
}

/** Equipo que excede lo disponible; vacío si todo cabe. */
export function faltantesDeEquipo(pedido: Record<string, number> | undefined, disp: Record<string, Disponible>): string[] {
  const faltan: string[] = [];
  for (const [id, c] of Object.entries(pedido || {})) {
    const d = disp[id];
    if (d && num(c) > d.disponible) faltan.push(`${d.nombre}: pediste ${num(c)}, quedan ${d.disponible}`);
  }
  return faltan;
}

export function equipoTexto(equipo: Record<string, number> | undefined, inventario: Equipo[]): string {
  const partes: string[] = [];
  for (const [id, c] of Object.entries(equipo || {})) {
    if (num(c) <= 0) continue;
    const it = inventario.find((i) => i.id === id);
    if (it) partes.push(`${num(c)}x ${it.nombre}`);
  }
  return partes.length ? partes.join(", ") : "Equipo estándar";
}

/** Un contrato existente con el mismo cliente y fecha (la versión anterior los fusionaba). */
export function buscarDuplicado(eventos: Evento[], cliente: string, fecha: string, ignorarId = ""): Evento | undefined {
  const c = cliente.trim().toLowerCase();
  return eventos.find((e) => e.id !== ignorarId && e.fecha === fecha && String(e.cliente || "").trim().toLowerCase() === c);
}
