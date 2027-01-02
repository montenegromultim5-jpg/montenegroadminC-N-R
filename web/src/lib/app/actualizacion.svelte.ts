// Avisa cuando hay una versión nueva y, en la app de Android, la descarga e instala sin desinstalar nada.
// La versión publicada se describe en actualizacion.json (raíz de GitHub Pages, se genera al publicar).
import { version } from "../../../package.json";
import { ES_APP, llamar } from "./puente";
import { esMasNueva, leerInfo, type InfoActualizacion } from "./version";

export type { InfoActualizacion };

export const SITIO = "https://montenegromultim5-jpg.github.io/montenegroadminC-N-R/";
export const URL_ACTUALIZACION = SITIO + "actualizacion.json";

interface InfoApp {
  versionCode: number;
  versionName: string;
  puedeInstalar: boolean;
}

interface EstadoNativo {
  estado: "nada" | "descargando" | "listo" | "error";
  bajados: number;
  total: number;
  error: string;
  versionCode: number;
  version: string;
  puedeInstalar: boolean;
}

const LLAVE_POSPUESTA = "montenegro_actualizacion_pospuesta";
const UN_DIA = 24 * 60 * 60 * 1000;
const CADA = 6 * 60 * 60 * 1000;

function pospuesta(v: string): boolean {
  try {
    const p = JSON.parse(localStorage.getItem(LLAVE_POSPUESTA) || "null") as { version: string; hasta: number } | null;
    return Boolean(p && p.version === v && Date.now() < p.hasta);
  } catch {
    return false;
  }
}

type Estado = "nada" | "buscando" | "al-dia" | "hay" | "descargando" | "lista" | "instalando" | "error";

class Actualizacion {
  /** Versión nueva publicada (si hay) */
  info = $state<InfoActualizacion | null>(null);
  estado = $state<Estado>("nada");
  /** 0 a 1 mientras se descarga */
  progreso = $state(0);
  error = $state("");
  /** La persona tocó «Después»: no se insiste hasta mañana */
  oculta = $state(false);
  revisado = $state(0);
  app = $state<InfoApp | null>(null);
  private iniciado = false;
  private sondeo: ReturnType<typeof setInterval> | null = null;

  /** Mostrar el aviso arriba de la pantalla */
  get aviso(): boolean {
    return !this.oculta && ["hay", "descargando", "lista", "instalando", "error"].includes(this.estado) && this.info !== null;
  }

  /** Para la página abierta desde un archivo descargado: recargar no trae la versión nueva */
  get desdeArchivo(): boolean {
    return !ES_APP && location.protocol === "file:";
  }

  iniciar(): void {
    if (this.iniciado) return;
    this.iniciado = true;
    setTimeout(() => void this.buscar(), 4000);
    setInterval(() => void this.buscar(), CADA);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - this.revisado > 60 * 60 * 1000) void this.buscar();
    });
  }

  async buscar(manual = false): Promise<void> {
    if (["buscando", "descargando", "instalando"].includes(this.estado)) return;
    const antes = this.estado;
    this.estado = "buscando";
    this.error = "";
    try {
      if (ES_APP && !this.app) this.app = await llamar<InfoApp>("infoApp");
      const r = await fetch(URL_ACTUALIZACION + "?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error("respuesta " + r.status);
      const info = leerInfo(await r.json());
      if (!info) throw new Error("archivo de versión no válido");
      this.revisado = Date.now();
      const actual = ES_APP && this.app ? { version, versionCode: this.app.versionCode } : { version };
      if (!esMasNueva(info, actual)) {
        this.info = null;
        this.estado = "al-dia";
        return;
      }
      this.info = info;
      if (manual) {
        this.oculta = false;
        localStorage.removeItem(LLAVE_POSPUESTA);
      } else {
        this.oculta = pospuesta(info.version);
      }
      this.estado = "hay";
      // En la app: si ya se había descargado (p. ej., la app se reinició al dar el permiso), queda lista
      if (ES_APP) {
        const e = await llamar<EstadoNativo>("estadoActualizacion");
        if (e.estado === "listo" && e.versionCode >= info.versionCode) this.estado = "lista";
        else if (e.estado === "descargando") this.seguirDescarga();
      }
    } catch (e) {
      // Sin internet o sin archivo publicado: no se molesta, salvo si la persona lo pidió
      this.estado = manual ? "error" : antes === "buscando" ? "nada" : antes;
      if (manual) this.error = "No se pudo revisar. Revisa tu internet e intenta de nuevo.";
      void e;
    }
  }

  despues(): void {
    this.oculta = true;
    if (this.info) {
      try {
        localStorage.setItem(LLAVE_POSPUESTA, JSON.stringify({ version: this.info.version, hasta: Date.now() + UN_DIA }));
      } catch {
        /* nada */
      }
    }
  }

  /** Botón principal del aviso */
  async actualizar(): Promise<void> {
    if (!this.info) return;
    if (!ES_APP) {
      if (this.desdeArchivo) window.open(SITIO, "_blank", "noopener");
      else location.reload();
      return;
    }
    if (this.estado === "lista") return this.instalar();
    this.error = "";
    this.progreso = 0;
    this.estado = "descargando";
    try {
      await llamar("descargarActualizacion", { url: SITIO + this.info.apk, sha256: this.info.sha256, version: this.info.version });
      this.seguirDescarga();
    } catch (e) {
      this.fallo(e);
    }
  }

  private seguirDescarga(): void {
    this.estado = "descargando";
    if (this.sondeo) clearInterval(this.sondeo);
    this.sondeo = setInterval(async () => {
      try {
        const e = await llamar<EstadoNativo>("estadoActualizacion");
        const total = e.total || this.info?.tamano || 0;
        this.progreso = total ? Math.min(1, e.bajados / total) : 0;
        if (e.estado === "descargando") return;
        if (this.sondeo) clearInterval(this.sondeo);
        this.sondeo = null;
        if (e.estado === "listo") {
          this.estado = "lista";
          void this.instalar();
        } else {
          this.fallo(new Error(e.error || "la descarga no terminó"));
        }
      } catch (err) {
        if (this.sondeo) clearInterval(this.sondeo);
        this.sondeo = null;
        this.fallo(err);
      }
    }, 500);
  }

  async instalar(): Promise<void> {
    this.estado = "instalando";
    this.error = "";
    try {
      await llamar("instalarActualizacion");
      // Android ya muestra «¿Actualizar esta app?»; si la persona cancela, el botón sigue aquí
      this.estado = "lista";
    } catch (e) {
      this.estado = "lista";
      const codigo = (e as { code?: string })?.code;
      this.error =
        codigo === "SIN_PERMISO"
          ? "Android necesita que actives «Permitir de esta fuente» para Montenegro. Toca «Instalar» otra vez y actívalo."
          : "No se pudo abrir el instalador: " + mensaje(e);
    }
  }

  private fallo(e: unknown): void {
    this.estado = "error";
    this.error = "No se pudo descargar la actualización (" + mensaje(e) + "). Intenta de nuevo con buena señal o wifi.";
  }
}

function mensaje(e: unknown): string {
  return e instanceof Error ? e.message : String((e as { message?: string })?.message || e || "error");
}

export const actualizacion = new Actualizacion();

/** «5.3 MB» */
export function tamanoLegible(bytes: number): string {
  if (!bytes) return "";
  return (bytes / (1024 * 1024)).toLocaleString("es-MX", { maximumFractionDigits: 1 }) + " MB";
}
