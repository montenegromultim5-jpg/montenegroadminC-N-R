/** Convierte cualquier entrada (texto, número, vacío) a número con 2 decimales. */
export function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
  const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "$1,250" o "$1,250.50" */
export function dinero(n: unknown): string {
  const v = num(n);
  return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** "$1,250.00" (siempre 2 decimales, para documentos) */
export function dinero2(n: unknown): string {
  const v = num(n);
  return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "1,250" sin signo, como en las plantillas de contrato */
export function miles(n: unknown): string {
  return num(n).toLocaleString("es-MX");
}
