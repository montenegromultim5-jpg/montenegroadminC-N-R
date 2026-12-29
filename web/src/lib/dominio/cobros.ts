// Todo lo que te deben, en un solo lugar: saldos de contratos, de notas y las deudas de "Por cobrar".
import { estadoDeuda } from "./contratos";
import { dinero, num, redondear } from "./dinero";
import { fechaCorta, fechaLocalISO } from "./fechas";
import { enFrase, normalizar, nuevoId, primerNombre } from "./texto";
import type { AbonoDeuda, Deuda, Deudor, Estado } from "./tipos";

// ---- Deudas de "Por cobrar" (misma estructura que la versión anterior) ----

export function pagadoDeuda(d: Deuda): number {
  return redondear((d.abonos || []).reduce((s, a) => s + num(a.monto), 0));
}

export function restaDeuda(d: Deuda): number {
  return Math.max(0, redondear(num(d.monto) - pagadoDeuda(d)));
}

export function restaDeudor(p: Deudor): number {
  return redondear((p.deudas || []).reduce((s, d) => s + restaDeuda(d), 0));
}

/** "Restan $200 de renta de equipo del 27/11/26. Dejó a cuenta $1,000 de $1,200." */
export function fraseDeuda(concepto: string, fecha: string, total: number, pagado: number): string {
  const resta = Math.max(0, redondear(total - pagado));
  const base = `${enFrase(concepto || "sin concepto")} del ${fechaCorta(fecha)}`;
  if (total > 0 && resta <= 0) return `Liquidado: ${base} (${dinero(total)}).`;
  return `Restan ${dinero(resta)} de ${base}.` + (pagado > 0 ? ` Dejó a cuenta ${dinero(pagado)} de ${dinero(total)}.` : " Todavía no ha dado nada a cuenta.");
}

export function buscarDeudorPorNombre(deudores: Deudor[], nombre: string): Deudor | undefined {
  const n = normalizar(nombre);
  return deudores.find((p) => normalizar(p.nombre) === n);
}

export function nuevaDeuda(
  deudores: Deudor[],
  datos: { nombre: string; telefono?: string; concepto: string; fecha: string; monto: number; anticipo?: number; nota?: string },
  personaId?: string,
): { persona: Deudor; deuda: Deuda } {
  let p = (personaId && deudores.find((x) => x.id === personaId)) || buscarDeudorPorNombre(deudores, datos.nombre);
  if (!p) {
    p = { id: nuevoId("per"), nombre: datos.nombre.trim(), telefono: datos.telefono?.trim() || "", creado: fechaLocalISO(), deudas: [] };
    deudores.push(p);
  } else {
    p.nombre = datos.nombre.trim() || p.nombre;
    if (datos.telefono?.trim()) p.telefono = datos.telefono.trim();
  }
  const deuda: Deuda = {
    id: nuevoId("deu"),
    concepto: datos.concepto.trim(),
    fecha: datos.fecha,
    monto: num(datos.monto),
    nota: datos.nota?.trim() || "",
    creado: fechaLocalISO(),
    abonos: [],
  };
  const ant = num(datos.anticipo);
  if (ant > 0) deuda.abonos.push({ id: nuevoId("abo"), fecha: datos.fecha, monto: ant, nota: "Dejó a cuenta" });
  p.deudas.push(deuda);
  p._mod = Date.now();
  return { persona: p, deuda };
}

export function abonarDeuda(p: Deudor, d: Deuda, monto: number, fecha = fechaLocalISO(), nota = ""): AbonoDeuda {
  const a: AbonoDeuda = { id: nuevoId("abo"), fecha, monto: num(monto), nota: nota.trim() };
  d.abonos.push(a);
  p._mod = Date.now();
  return a;
}

export function mensajeRecordatorio(p: Deudor, negocio: string): string {
  const pendientes = p.deudas.filter((d) => restaDeuda(d) > 0);
  const lineas = pendientes.map(
    (d) => `• ${d.concepto} (${fechaCorta(d.fecha)}): restan ${dinero(restaDeuda(d))}` + (pagadoDeuda(d) > 0 ? `, abonaste ${dinero(pagadoDeuda(d))} de ${dinero(d.monto)}` : ""),
  );
  return `Hola ${primerNombre(p.nombre)}, te saluda ${negocio || "Montenegro Multimedia"}.\nTe comparto tu saldo pendiente:\n${lineas.join("\n")}\n\nTotal pendiente: ${dinero(restaDeudor(p))}.\n¡Muchas gracias!`;
}

// ---- Vista unificada ----

export type OrigenCobro = "contrato" | "nota" | "deuda";

export interface Cobro {
  origen: OrigenCobro;
  id: string;
  /** Persona que debe */
  quien: string;
  telefono: string;
  concepto: string;
  fecha: string;
  total: number;
  pagado: number;
  resta: number;
  /** Recargo por atraso (solo contratos) */
  recargo: number;
  urgente: boolean;
  /** Ids para encontrar el registro */
  ref: { eventoId?: string; notaId?: string; deudorId?: string; deudaId?: string };
}

export function cobrosPendientes(estado: Estado, hoy = new Date()): Cobro[] {
  const lista: Cobro[] = [];
  for (const ev of estado.eventos) {
    const d = estadoDeuda(ev, hoy);
    if (d.deudaBase <= 0) continue;
    lista.push({
      origen: "contrato",
      id: "c_" + ev.id,
      quien: ev.cliente,
      telefono: ev.telefono || "",
      concepto: ev.paqueteNombre || "Contrato",
      fecha: ev.fecha,
      total: num(ev.total),
      pagado: d.totalAbonado,
      resta: d.deudaBase,
      recargo: d.recargo,
      urgente: d.numSanciones > 0,
      ref: { eventoId: ev.id },
    });
  }
  for (const n of estado.notasGuardadas) {
    const resta = Math.max(0, redondear(num(n.total) - num(n.anticipo)));
    if (resta <= 0) continue;
    lista.push({
      origen: "nota",
      id: "n_" + n.id,
      quien: n.cliente || "Cliente mostrador",
      telefono: n.telefono || "",
      concepto: `Nota ${n.folio}` + (n.direccion ? ` (${n.direccion})` : ""),
      fecha: n.fecha,
      total: num(n.total),
      pagado: num(n.anticipo),
      resta,
      recargo: 0,
      urgente: false,
      ref: { notaId: n.id },
    });
  }
  for (const p of estado.deudores) {
    for (const d of p.deudas) {
      const resta = restaDeuda(d);
      if (resta <= 0) continue;
      lista.push({
        origen: "deuda",
        id: "d_" + d.id,
        quien: p.nombre,
        telefono: p.telefono || "",
        concepto: d.concepto,
        fecha: d.fecha,
        total: num(d.monto),
        pagado: pagadoDeuda(d),
        resta,
        recargo: 0,
        urgente: false,
        ref: { deudorId: p.id, deudaId: d.id },
      });
    }
  }
  return lista.sort((a, b) => Number(b.urgente) - Number(a.urgente) || b.resta - a.resta);
}

export function totalPorCobrar(cobros: Cobro[]): number {
  return redondear(cobros.reduce((s, c) => s + c.resta, 0));
}

/** Los saldos se ven y se suman por separado: eventos (contratos), personas (deudas anotadas a mano) y notas. Nunca juntos. */
export const GRUPOS_COBRO: { id: OrigenCobro; nombre: string; singular: string; plural: string }[] = [
  { id: "contrato", nombre: "Eventos", singular: "contrato", plural: "contratos" },
  { id: "deuda", nombre: "Personas", singular: "persona", plural: "personas" },
  { id: "nota", nombre: "Notas", singular: "nota", plural: "notas" },
];

export interface GrupoCobro {
  total: number;
  /** Contratos, personas o notas con saldo (en personas se cuenta a cada quien una vez) */
  cuantos: number;
  cobros: Cobro[];
}

export function cobrosPorGrupo(cobros: Cobro[]): Record<OrigenCobro, GrupoCobro> {
  const grupo = (origen: OrigenCobro): GrupoCobro => {
    const lista = cobros.filter((c) => c.origen === origen);
    const cuantos = origen === "deuda" ? new Set(lista.map((c) => c.ref.deudorId)).size : lista.length;
    return { total: totalPorCobrar(lista), cuantos, cobros: lista };
  };
  return { contrato: grupo("contrato"), deuda: grupo("deuda"), nota: grupo("nota") };
}

export interface PersonaConSaldo {
  deudorId: string;
  quien: string;
  telefono: string;
  resta: number;
  cobros: Cobro[];
}

/** Las deudas de persona, juntas por persona (cada una con sus conceptos), la que más debe primero. */
export function deudasPorPersona(cobros: Cobro[]): PersonaConSaldo[] {
  const mapa = new Map<string, PersonaConSaldo>();
  for (const c of cobros) {
    if (c.origen !== "deuda" || !c.ref.deudorId) continue;
    let p = mapa.get(c.ref.deudorId);
    if (!p) mapa.set(c.ref.deudorId, (p = { deudorId: c.ref.deudorId, quien: c.quien, telefono: c.telefono, resta: 0, cobros: [] }));
    p.cobros.push(c);
    p.resta = redondear(p.resta + c.resta);
  }
  for (const p of mapa.values()) p.cobros.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return [...mapa.values()].sort((a, b) => b.resta - a.resta);
}
