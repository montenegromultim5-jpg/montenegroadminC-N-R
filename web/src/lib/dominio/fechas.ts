// Fechas siempre en hora LOCAL ("AAAA-MM-DD"). Nunca toISOString(), que usa UTC
// y en México marca el día siguiente después de las 6 p. m.

const dos = (n: number) => String(n).padStart(2, "0");

export function fechaLocalISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function esFechaISO(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/** Convierte "AAAA-MM-DD" a Date local a medianoche (sin desfase de zona horaria). */
export function aFechaLocal(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, (m || 1) - 1, d || 1);
}

/** Días de hoy a la fecha: positivo = falta, negativo = ya pasó. */
export function diasHasta(iso: string | undefined, hoy: Date = new Date()): number {
  if (!esFechaISO(iso)) return 0;
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((aFechaLocal(iso).getTime() - h.getTime()) / 86_400_000);
}

export function sumarDias(iso: string, dias: number): string {
  const d = aFechaLocal(iso);
  d.setDate(d.getDate() + dias);
  return fechaLocalISO(d);
}

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
export const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "08/12/2026" */
export function fechaDMY(iso: string | undefined): string {
  if (!esFechaISO(iso)) return iso || "";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/** "08/12/26" */
export function fechaCorta(iso: string | undefined): string {
  if (!esFechaISO(iso)) return iso || "sin fecha";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a.slice(2)}`;
}

/** "lunes 8 de diciembre" (con año si no es el actual) */
export function fechaLarga(iso: string | undefined, conDiaSemana = true, hoy: Date = new Date()): string {
  if (!esFechaISO(iso)) return iso || "";
  const d = aFechaLocal(iso);
  const base = `${d.getDate()} de ${MESES[d.getMonth()]}`;
  const anio = d.getFullYear() !== hoy.getFullYear() ? ` de ${d.getFullYear()}` : "";
  return (conDiaSemana ? `${DIAS_SEMANA[d.getDay()]} ` : "") + base + anio;
}

/** "8 dic" */
export function fechaMini(iso: string | undefined): string {
  if (!esFechaISO(iso)) return "";
  const d = aFechaLocal(iso);
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
}

/** "diciembre 2026" a partir de "2026-12" */
export function nombreMes(ym: string): string {
  const [a, m] = ym.split("-").map(Number);
  if (!a || !m) return ym;
  return `${MESES[m - 1]} ${a}`;
}

/** "Hoy", "Mañana", "En 3 días", "Hace 2 días" */
export function relativo(iso: string | undefined, hoy: Date = new Date()): string {
  if (!esFechaISO(iso)) return "";
  const n = diasHasta(iso, hoy);
  if (n === 0) return "Hoy";
  if (n === 1) return "Mañana";
  if (n === -1) return "Ayer";
  return n > 0 ? `En ${n} días` : `Hace ${-n} días`;
}

/** Duración en horas entre "HH:MM" (cruza medianoche). */
export function duracionHoras(inicio?: string, fin?: string): number {
  if (!inicio || !fin) return 0;
  const [h1, m1] = inicio.split(":").map(Number);
  const [h2, m2] = fin.split(":").map(Number);
  if ([h1, m1, h2, m2].some((v) => Number.isNaN(v))) return 0;
  let a = h1 * 60 + m1;
  let b = h2 * 60 + m2;
  if (b < a) b += 24 * 60;
  return Math.round(((b - a) / 60) * 10) / 10;
}
