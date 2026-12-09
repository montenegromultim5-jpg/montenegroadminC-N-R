// Mezcla de tres vías entre lo último sincronizado (base), lo de este dispositivo (local) y la nube (remoto).
// Se compara registro por registro (por su "id"), así dos dispositivos pueden editar cosas distintas
// al mismo tiempo sin pisarse. La base se guarda como "huellas" (hashes), no como copia completa.
import { COLECCIONES_CON_ID } from "../dominio/tipos";

/** JSON con las llaves ordenadas: dos objetos iguales producen exactamente el mismo texto. */
export function jsonEstable(v: unknown): string {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map((x) => jsonEstable(x === undefined ? null : x)).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + jsonEstable(o[k])).join(",") + "}";
}

/** Huella corta (FNV-1a de 32 bits sobre el JSON estable). */
export function huella(v: unknown): string {
  const s = jsonEstable(v);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36) + "." + s.length.toString(36);
}

/** Huellas de una clave: por registro en colecciones con id, por campo en config, una sola en lo demás. */
export interface HuellaClave {
  todo: string;
  partes?: Record<string, string>;
}
export type Base = Record<string, HuellaClave>;

const CON_ID = new Set<string>(COLECCIONES_CON_ID);
const IGNORAR = new Set(["updatedAt"]);

function idDe(r: unknown): string | null {
  return r && typeof r === "object" && typeof (r as { id?: unknown }).id === "string" ? (r as { id: string }).id : null;
}

export function huellaDeClave(clave: string, valor: unknown): HuellaClave {
  const h: HuellaClave = { todo: huella(valor) };
  if (CON_ID.has(clave) && Array.isArray(valor)) {
    h.partes = {};
    for (const r of valor) {
      const id = idDe(r);
      if (id) h.partes[id] = huella(r);
    }
  } else if (clave === "config" && valor && typeof valor === "object") {
    h.partes = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) h.partes[k] = huella(v);
  }
  return h;
}

export function baseDesde(estado: Record<string, unknown>): Base {
  const b: Base = {};
  for (const [k, v] of Object.entries(estado)) if (!IGNORAR.has(k)) b[k] = huellaDeClave(k, v);
  return b;
}

const marca = (r: unknown) => Number((r as { _mod?: unknown })?._mod) || 0;

function mezclarColeccion(base: HuellaClave | undefined, local: unknown[], remoto: unknown[]): unknown[] {
  const bp = base?.partes ?? {};
  const porIdLocal = new Map<string, unknown>();
  const porIdRemoto = new Map<string, unknown>();
  const sinIdLocal: unknown[] = [];
  for (const r of local) {
    const id = idDe(r);
    if (id) porIdLocal.set(id, r);
    else sinIdLocal.push(r);
  }
  for (const r of remoto) {
    const id = idDe(r);
    if (id) porIdRemoto.set(id, r);
  }
  const orden: string[] = [...porIdLocal.keys()];
  for (const id of porIdRemoto.keys()) if (!porIdLocal.has(id)) orden.push(id);

  const resultado: unknown[] = [];
  for (const id of orden) {
    const l = porIdLocal.get(id);
    const r = porIdRemoto.get(id);
    const b = bp[id];
    if (l !== undefined && r !== undefined) {
      const hl = huella(l);
      const hr = huella(r);
      if (hl === hr || hr === b) resultado.push(l); // iguales, o solo cambió aquí
      else if (hl === b) resultado.push(r); // solo cambió en la nube
      else resultado.push(marca(r) > marca(l) ? r : l); // cambió en los dos: gana el más reciente
    } else if (l !== undefined) {
      // No está en la nube: o es nuevo aquí, o lo borraron allá
      if (b === undefined || huella(l) !== b) resultado.push(l);
    } else if (r !== undefined) {
      // No está aquí: o es nuevo en la nube, o lo borré aquí
      if (b === undefined || huella(r) !== b) resultado.push(r);
    }
  }
  return [...resultado, ...sinIdLocal];
}

function mezclarConfig(base: HuellaClave | undefined, local: Record<string, unknown>, remoto: Record<string, unknown>): Record<string, unknown> {
  const bp = base?.partes ?? {};
  const r: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(remoto), ...Object.keys(local)])) {
    const l = local[k];
    const re = remoto[k];
    if (!(k in local)) r[k] = re;
    else if (!(k in remoto)) r[k] = l;
    else if (huella(l) === bp[k]) r[k] = re;
    else r[k] = l;
  }
  return r;
}

/** Mezcla el valor de UNA clave del estado. */
export function mezclarClave(clave: string, base: HuellaClave | undefined, local: unknown, remoto: unknown): unknown {
  if (remoto === undefined || remoto === null) return local;
  if (local === undefined || local === null) return remoto;
  const hl = huella(local);
  const hr = huella(remoto);
  if (hl === hr) return local;
  if (base && hr === base.todo) return local; // la nube no cambió
  if (base && hl === base.todo) return remoto; // aquí no cambió
  if (CON_ID.has(clave) && Array.isArray(local) && Array.isArray(remoto)) return mezclarColeccion(base, local, remoto);
  if (clave === "config" && typeof local === "object" && typeof remoto === "object") {
    return mezclarConfig(base, local as Record<string, unknown>, remoto as Record<string, unknown>);
  }
  // Valores de un solo bloque (borradores de este dispositivo): se queda el de aquí
  return local;
}

/** Claves cuyo valor local ya no coincide con lo último sincronizado. */
export function clavesCambiadas(estado: Record<string, unknown>, base: Base): string[] {
  return Object.keys(estado).filter((k) => !IGNORAR.has(k) && huella(estado[k]) !== base[k]?.todo);
}
