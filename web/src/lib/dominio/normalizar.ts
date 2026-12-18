// Lee datos de cualquier versión anterior (v3, v4, v5 y la nube) y completa lo que falte,
// con las mismas reglas que la función cargarEstado() de la versión anterior.
import { convertirTextoGoogleDocEnPlantillaDinamica } from "./plantilla-google-docs";
import {
  COSTOS_MAQUILA_DEFAULT,
  GDOC_URL_1_DEFAULT,
  GDOC_URL_2_DEFAULT,
  PRODUCTOS_REMISION_DEFAULT,
  estadoInicial,
} from "./predeterminados";
import { extraerPuntosSoloConEtiqueta, textoDesdePuntos } from "./puntos";
import type { Estado } from "./tipos";

const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Firebase convierte arreglos con huecos en objetos {0: ..., 2: ...}; esto los regresa a arreglo. */
export function comoArreglo<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v.filter((x) => x !== null && x !== undefined) as T[];
  if (v && typeof v === "object") return Object.values(v as Record<string, T>).filter((x) => x !== null && x !== undefined);
  return [];
}

const LISTAS = [
  "paquetes", "productosRemision", "catalogoMaquila", "calculadoraMaquilaItems", "ordenesMaquila", "marcosCatalogo",
  "inventario", "perfilesClientesRenta", "sesiones", "eventos", "rentas", "notasGuardadas", "remisionItems", "deudores",
] as const;

export function normalizarEstado(entrada: unknown): Estado {
  const base = estadoInicial();
  if (!entrada || typeof entrada !== "object") return base;
  const crudo = entrada as Record<string, unknown>;

  const estado = { ...base, ...crudo } as Estado;
  estado.config = { ...base.config, ...((crudo.config as object) || {}) };

  for (const k of LISTAS) {
    const tenia = k in crudo;
    (estado as Record<string, unknown>)[k] = tenia ? comoArreglo((crudo as Record<string, unknown>)[k]) : (base as Record<string, unknown>)[k];
  }

  const c = estado.config;
  c.plantilla1 = convertirTextoGoogleDocEnPlantillaDinamica(c.plantilla1, 1);
  c.plantilla2 = convertirTextoGoogleDocEnPlantillaDinamica(c.plantilla2, 2);
  if (!c.gdocUrl1) c.gdocUrl1 = GDOC_URL_1_DEFAULT;
  if (!c.gdocUrl2) c.gdocUrl2 = GDOC_URL_2_DEFAULT;
  if (c.inversionBasePaquete === undefined || c.inversionBasePaquete === null) c.inversionBasePaquete = 1000;
  if (!c.diasAlertaNota) c.diasAlertaNota = 5;
  if (!c.diasAlertaContrato) c.diasAlertaContrato = 12;

  if (estado.productosRemision.length === 0) estado.productosRemision = copia(PRODUCTOS_REMISION_DEFAULT);
  if (estado.catalogoMaquila.length === 0) estado.catalogoMaquila = copia(COSTOS_MAQUILA_DEFAULT);

  for (const p of estado.paquetes) {
    if (p.inversion === undefined || p.inversion === null) p.inversion = c.inversionBasePaquete;
    if (p.descripcion && !p.descripcion.includes("1.")) {
      const { puntos } = extraerPuntosSoloConEtiqueta(p.descripcion);
      if (puntos.length > 0) p.descripcion = textoDesdePuntos(puntos);
    }
  }

  // Registros: arreglos internos que Firebase pudo haber convertido en objetos
  for (const ev of estado.eventos) {
    if (ev.abonos !== undefined) ev.abonos = comoArreglo(ev.abonos);
    if (ev.bloques !== undefined) ev.bloques = comoArreglo(ev.bloques);
    if (!ev.equipo || typeof ev.equipo !== "object") ev.equipo = {};
  }
  for (const n of estado.notasGuardadas) n.items = comoArreglo(n.items);
  for (const r of estado.rentas) if (!r.equipo || typeof r.equipo !== "object") r.equipo = {};
  for (const o of estado.ordenesMaquila) o.items = comoArreglo(o.items);
  for (const d of estado.deudores) {
    d.deudas = comoArreglo(d.deudas);
    for (const deuda of d.deudas) deuda.abonos = comoArreglo(deuda.abonos);
  }
  return estado;
}

/** Normaliza el valor de una sola clave del estado (por ejemplo, lo que llega de la nube). */
export function normalizarClave(clave: string, valor: unknown): unknown {
  if (valor === undefined || valor === null) return valor;
  return (normalizarEstado({ [clave]: valor }) as unknown as Record<string, unknown>)[clave];
}
