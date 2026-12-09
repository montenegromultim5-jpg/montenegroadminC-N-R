// Conexión con Firebase Realtime Database por REST (lo mismo que usaba la versión anterior:
// GET/PUT y EventSource sobre "montenegro_suite"), más inicio de sesión opcional con correo y contraseña.

export const RUTA = "montenegro_suite";

export interface ConfigNube {
  url: string;
  projectId: string;
  apiKey: string;
}

/** Acepta la URL de la base, el bloque firebaseConfig completo o solo el nombre del proyecto. */
export function leerConfigNube(texto: string | undefined): ConfigNube | null {
  const t = (texto || "").trim();
  if (!t) return null;
  const mUrl = t.match(/https?:\/\/[a-zA-Z0-9-]+(?:\.firebaseio\.com|\.[a-z0-9-]+\.firebasedatabase\.app)/i);
  let url = mUrl ? mUrl[0].replace(/\/+$/, "") : "";
  const projectId = t.match(/projectId\s*:\s*["']([a-zA-Z0-9-]+)["']/)?.[1] || "";
  const apiKey = t.match(/apiKey\s*:\s*["']([a-zA-Z0-9_-]+)["']/)?.[1] || "";
  if (!url && projectId) url = `https://${projectId}-default-rtdb.firebaseio.com`;
  if (!url && /^[a-zA-Z0-9-]+$/.test(t) && t.length > 4) url = `https://${t}-default-rtdb.firebaseio.com`;
  return url ? { url, projectId, apiKey } : null;
}

// ---------- Sesión (opcional) ----------

export interface SesionNube {
  correo: string;
  apiKey: string;
  refreshToken: string;
  idToken?: string;
  vence?: number;
}

const LLAVE_SESION = "montenegro_nube_sesion";

export function sesionGuardada(): SesionNube | null {
  try {
    const s = JSON.parse(localStorage.getItem(LLAVE_SESION) || "null");
    return s && s.refreshToken && s.apiKey ? s : null;
  } catch {
    return null;
  }
}

function guardarSesion(s: SesionNube | null) {
  try {
    if (s) localStorage.setItem(LLAVE_SESION, JSON.stringify({ correo: s.correo, apiKey: s.apiKey, refreshToken: s.refreshToken }));
    else localStorage.removeItem(LLAVE_SESION);
  } catch {
    /* sin almacenamiento disponible */
  }
}

function mensajeError(codigo: string): string {
  if (/EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS/.test(codigo)) return "El correo o la contraseña no coinciden.";
  if (/USER_DISABLED/.test(codigo)) return "Esa cuenta está desactivada en Firebase.";
  if (/TOO_MANY_ATTEMPTS/.test(codigo)) return "Demasiados intentos. Espera unos minutos.";
  if (/API_KEY|CONFIGURATION_NOT_FOUND|OPERATION_NOT_ALLOWED/.test(codigo)) return "Firebase no tiene activado el acceso con correo y contraseña, o la apiKey no es correcta.";
  return "No se pudo iniciar sesión (" + codigo + ").";
}

export async function iniciarSesion(correo: string, contrasena: string, apiKey: string): Promise<SesionNube> {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: correo, password: contrasena, returnSecureToken: true }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(mensajeError(d?.error?.message || String(r.status)));
  const s: SesionNube = { correo, apiKey, refreshToken: d.refreshToken, idToken: d.idToken, vence: Date.now() + (Number(d.expiresIn) || 3600) * 1000 - 60_000 };
  guardarSesion(s);
  return s;
}

export function cerrarSesion() {
  guardarSesion(null);
}

/** Token vigente para la base de datos; lo renueva cuando está por vencer. */
export async function tokenVigente(s: SesionNube): Promise<string> {
  if (s.idToken && s.vence && Date.now() < s.vence) return s.idToken;
  const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(s.apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(s.refreshToken)}`,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("La sesión venció; vuelve a iniciar sesión.");
  s.idToken = d.id_token;
  s.refreshToken = d.refresh_token || s.refreshToken;
  s.vence = Date.now() + (Number(d.expires_in) || 3600) * 1000 - 60_000;
  guardarSesion(s);
  return s.idToken as string;
}

// ---------- Base de datos ----------

export type EventoNube = { tipo: "put" | "patch"; ruta: string; datos: unknown };

export class ClienteNube {
  private fuente: EventSource | null = null;
  private sondeo: ReturnType<typeof setInterval> | null = null;

  constructor(
    readonly url: string,
    private token: () => Promise<string | null>,
  ) {}

  private async dir(ruta: string): Promise<string> {
    const t = await this.token();
    return `${this.url}/${ruta}.json${t ? `?auth=${encodeURIComponent(t)}` : ""}`;
  }

  private async pedir(ruta: string, init?: RequestInit): Promise<unknown> {
    const r = await fetch(await this.dir(ruta), { cache: "no-store", ...init });
    if (r.status === 401 || r.status === 403) throw new ErrorNube("permiso", "Firebase rechazó el acceso: revisa las reglas o inicia sesión.");
    if (!r.ok) throw new ErrorNube("red", `Firebase respondió ${r.status}.`);
    return r.json();
  }

  leerTodo() {
    return this.pedir(RUTA) as Promise<Record<string, unknown> | null>;
  }

  leerClave(clave: string) {
    return this.pedir(`${RUTA}/${clave}`);
  }

  async escribirClave(clave: string, valor: unknown): Promise<void> {
    await this.pedir(`${RUTA}/${clave}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(valor ?? null) });
  }

  async escribirTodo(estado: Record<string, unknown>): Promise<void> {
    await this.pedir(RUTA, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(estado) });
  }

  /** Escucha cambios en tiempo real; si el canal en vivo falla, revisa cada 30 segundos. */
  async escuchar(alCambiar: (e: EventoNube) => void, alEstado: (enVivo: boolean, error?: string) => void): Promise<void> {
    this.detener();
    const iniciarSondeo = () => {
      if (this.sondeo) return;
      this.sondeo = setInterval(async () => {
        try {
          alCambiar({ tipo: "put", ruta: "/", datos: await this.leerTodo() });
          alEstado(true);
        } catch (e) {
          alEstado(false, (e as Error).message);
        }
      }, 30_000);
    };
    if (typeof EventSource === "undefined") return iniciarSondeo();
    try {
      const fuente = new EventSource(await this.dir(RUTA));
      this.fuente = fuente;
      const manejar = (tipo: "put" | "patch") => (ev: MessageEvent) => {
        try {
          const p = JSON.parse(ev.data);
          if (p && typeof p.path === "string") alCambiar({ tipo, ruta: p.path, datos: p.data });
        } catch {
          /* paquete inválido: se ignora */
        }
      };
      fuente.addEventListener("put", manejar("put") as EventListener);
      fuente.addEventListener("patch", manejar("patch") as EventListener);
      fuente.addEventListener("open", () => alEstado(true));
      // El permiso de la sesión dura una hora: al vencer se vuelve a escuchar con uno nuevo
      fuente.addEventListener("auth_revoked", () => {
        if (this.fuente === fuente) void this.escuchar(alCambiar, alEstado);
      });
      fuente.addEventListener("cancel", () => alEstado(false, "Firebase canceló la conexión: revisa las reglas o inicia sesión."));
      fuente.onerror = () => {
        if (fuente.readyState === EventSource.CLOSED) {
          alEstado(false, "Sin conexión en vivo; se revisará cada 30 segundos.");
          iniciarSondeo();
        }
      };
    } catch {
      iniciarSondeo();
    }
  }

  detener() {
    this.fuente?.close();
    this.fuente = null;
    if (this.sondeo) clearInterval(this.sondeo);
    this.sondeo = null;
  }
}

export class ErrorNube extends Error {
  constructor(
    readonly tipo: "permiso" | "red",
    mensaje: string,
  ) {
    super(mensaje);
  }
}
