// Un color por tipo de cosa, para reconocerlas de un vistazo en toda la app.
export type Tono = "turquesa" | "rosa" | "verde" | "violeta" | "naranja" | "azul" | "ambar" | "gris";

export const TONO = {
  contrato: "turquesa",
  evento: "turquesa",
  cobro: "rosa",
  deuda: "rosa",
  pago: "verde",
  sesion: "violeta",
  calendario: "violeta",
  nota: "naranja",
  renta: "azul",
  costos: "ambar",
  ajustes: "gris",
} as const satisfies Record<string, Tono>;

/** Color de cada sección del menú (la ruta sin "#/"). */
export const TONO_SECCION: Record<string, Tono> = {
  "": "turquesa",
  contratos: "turquesa",
  cobros: "rosa",
  calendario: "violeta",
  notas: "naranja",
  rentas: "azul",
  costos: "ambar",
  ajustes: "gris",
};

/** Etapas de producción: gris por iniciar, ámbar en edición, violeta en selección, azul listo, verde entregado. */
export const TONO_ETAPA: Record<string, Tono> = {
  pendiente: "gris",
  proceso: "ambar",
  seleccion: "violeta",
  listo: "azul",
  entregado: "verde",
};

/** Estados de una nota: mismos colores que las etapas. */
export const TONO_ESTADO_NOTA: Record<string, Tono> = {
  pendiente: "gris",
  proceso: "ambar",
  listo: "azul",
  entregado: "verde",
};

export const claseTono = (t: Tono) => `tono-${t}`;

/** Porcentaje pagado (0 a 100) para la barra de avance. */
export function avance(pagado: number, total: number): string {
  if (!(total > 0)) return pagado > 0 ? "100%" : "0%";
  return `${Math.max(0, Math.min(100, Math.round((pagado / total) * 100)))}%`;
}
