// Reglas para decidir si la versión publicada es más nueva (sin tocar el navegador: se prueban solas).

export interface InfoActualizacion {
  version: string;
  versionCode: number;
  fecha: string;
  apk: string;
  sha256: string;
  tamano: number;
  novedades: string[];
}

/** -1, 0 o 1 al comparar «2.10.0» con «2.9.3». */
export function compararVersiones(a: string, b: string): number {
  const pa = String(a).split(".").map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** Revisa que el archivo publicado tenga lo necesario (y nada raro) antes de ofrecerlo. */
export function leerInfo(d: unknown): InfoActualizacion | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  const v = String(o.version || "");
  const apk = String(o.apk || "");
  const sha = String(o.sha256 || "").toLowerCase();
  if (!/^\d+\.\d+\.\d+$/.test(v)) return null;
  if (!/^descargas\/[\w.-]+\.apk$/.test(apk) || !/^[0-9a-f]{64}$/.test(sha)) return null;
  const code = Number(o.versionCode);
  if (!Number.isSafeInteger(code) || code <= 0) return null;
  return {
    version: v,
    versionCode: code,
    fecha: String(o.fecha || ""),
    apk,
    sha256: sha,
    tamano: Number(o.tamano) || 0,
    novedades: Array.isArray(o.novedades) ? o.novedades.map(String).filter(Boolean).slice(0, 12) : [],
  };
}

/** ¿La versión publicada es más nueva que la que está abierta? En la app se compara el número de compilación. */
export function esMasNueva(info: InfoActualizacion, actual: { version: string; versionCode?: number }): boolean {
  if (actual.versionCode !== undefined) return info.versionCode > actual.versionCode;
  return compararVersiones(info.version, actual.version) > 0;
}
