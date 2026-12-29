// Balance de contratos por mes (misma cuenta que el Inicio de la versión anterior).
import { estadoDeuda, inversionEfectiva } from "./contratos";
import { num, redondear } from "./dinero";
import type { Estado } from "./tipos";

export interface Balance {
  eventos: number;
  bruto: number;
  inversion: number;
  neto: number;
  cobrado: number;
  porLiquidar: number;
  pctCobrado: number;
  /** Dinero que entró en el mes, por separado: pagos de contratos, anticipos de notas y pagos de deudas de persona */
  cobradoEventos: number;
  cobradoNotas: number;
  cobradoPersonas: number;
}

/** ym = "AAAA-MM" para un mes, o "" para todo. Los contratos se cuentan por la fecha del evento. */
export function balance(estado: Estado, ym: string, hoy = new Date()): Balance {
  const eventos = ym ? estado.eventos.filter((e) => String(e.fecha || "").startsWith(ym)) : estado.eventos;
  let bruto = 0, inversion = 0, cobrado = 0, porLiquidar = 0;
  for (const ev of eventos) {
    const d = estadoDeuda(ev, hoy);
    bruto += num(ev.total);
    inversion += inversionEfectiva(ev, estado.paquetes, estado.config);
    cobrado += d.totalAbonado;
    porLiquidar += d.deudaBase;
  }
  // Dinero que realmente entró en ese mes (pagos con fecha del mes). Las deudas de persona van aparte de los eventos.
  let cobradoEventos = 0, cobradoNotas = 0, cobradoPersonas = 0;
  if (ym) {
    for (const ev of estado.eventos) for (const a of ev.abonos || []) if (String(a.fecha || "").startsWith(ym)) cobradoEventos += num(a.monto);
    for (const n of estado.notasGuardadas) if (String(n.fecha || "").startsWith(ym)) cobradoNotas += num(n.anticipo);
    for (const p of estado.deudores) for (const d of p.deudas) for (const a of d.abonos) if (String(a.fecha || "").startsWith(ym)) cobradoPersonas += num(a.monto);
  }
  return {
    eventos: eventos.length,
    bruto: redondear(bruto),
    inversion: redondear(inversion),
    neto: Math.max(0, redondear(bruto - inversion)),
    cobrado: redondear(cobrado),
    porLiquidar: redondear(porLiquidar),
    pctCobrado: bruto > 0 ? Math.min(100, Math.round((cobrado / bruto) * 100)) : 0,
    cobradoEventos: redondear(cobradoEventos),
    cobradoNotas: redondear(cobradoNotas),
    cobradoPersonas: redondear(cobradoPersonas),
  };
}

/** Meses con contratos, más el actual, ordenados. */
export function mesesConContratos(estado: Estado, actual: string): string[] {
  const s = new Set<string>([actual]);
  for (const e of estado.eventos) if (e.fecha && e.fecha.length >= 7) s.add(e.fecha.slice(0, 7));
  return [...s].sort();
}
