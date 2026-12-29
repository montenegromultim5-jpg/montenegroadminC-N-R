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
  /** Identificador de la cuenta en Firebase (localId) */
  uid?: string;
  idToken?: string;
  vence?: number;
}

// Direcciones de Firebase Authentication (las pruebas las redirigen al emulador)
const AUTH = "https://identitytoolkit.googleapis.com/v1";
const TOKEN = "https://securetoken.googleapis.com/v1/token";

/** Lee el uid dentro del token (sin verificarlo: solo para saber quién es). */
export function uidDeToken(token: string | undefined): string {
  try {
    const p = JSON.parse(atob(String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return String(p.user_id || p.sub || "");
  } catch {
    return "";
  }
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
    if (s) localStorage.setItem(LLAVE_SESION, JSON.stringify({ correo: s.correo, apiKey: s.apiKey, refreshToken: s.refreshToken, uid: s.uid }));
    else localStorage.removeItem(LLAVE_SESION);
  } catch {
    /* sin almacenamiento disponible */
  }
}

function mensajeError(codigo: string): string {
  if (/EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS/.test(codigo)) return "El correo o la contraseña no coinciden.";
  if (/USER_DISABLED/.test(codigo)) return "Esa cuenta está desactivada en Firebase.";
  if (/TOO_MANY_ATTEMPTS/.test(codigo)) return "Demasiados intentos. Espera unos minutos.";
  if (/EMAIL_EXISTS/.test(codigo)) return "Ya existe una cuenta con ese correo.";
  if (/INVALID_EMAIL/.test(codigo)) return "Ese correo no es válido.";
  if (/WEAK_PASSWORD|PASSWORD_DOES_NOT_MEET_REQUIREMENTS/.test(codigo)) return "La contraseña no cumple lo que pide Firebase: usa 8 o más caracteres, con letras y números.";
  if (/ADMIN_ONLY_OPERATION/.test(codigo)) return "Firebase no deja crear cuentas desde la app. Para dar de alta a alguien, prende «Habilitar creación (registro)» en Authentication > Configuración > Acciones del usuario, y apágalo al terminar.";
  if (/API_KEY|CONFIGURATION_NOT_FOUND|OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED/.test(codigo)) return "Firebase no tiene activado el acceso con correo y contraseña, o la apiKey no es correcta.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(codigo)) return "Sin conexión a internet. Revisa la señal e intenta de nuevo.";
  return "No se pudo completar (" + codigo + ").";
}

async function llamarAuth(metodo: string, apiKey: string, cuerpo: object): Promise<Record<string, string>> {
  let r: Response;
  try {
    r = await fetch(`${AUTH}/${metodo}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
  } catch (e) {
    throw new Error(mensajeError((e as Error).message || "Failed to fetch"));
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(mensajeError(d?.error?.message || String(r.status)));
  return d;
}

function sesionDe(correo: string, apiKey: string, d: Record<string, string>): SesionNube {
  return { correo, apiKey, uid: d.localId || uidDeToken(d.idToken), refreshToken: d.refreshToken, idToken: d.idToken, vence: Date.now() + (Number(d.expiresIn) || 3600) * 1000 - 60_000 };
}

/** Entra con correo y contraseña. Con guardar=false solo comprueba (no cambia la sesión del dispositivo). */
export async function iniciarSesion(correo: string, contrasena: string, apiKey: string, guardar = true): Promise<SesionNube> {
  const d = await llamarAuth("accounts:signInWithPassword", apiKey, { email: correo, password: contrasena, returnSecureToken: true });
  const s = sesionDe(correo, apiKey, d);
  if (guardar) guardarSesion(s);
  return s;
}

/** Crea una cuenta nueva. No toca la sesión de este dispositivo (sirve para dar de alta a un colaborador). */
export async function crearCuenta(correo: string, contrasena: string, apiKey: string): Promise<SesionNube> {
  const d = await llamarAuth("accounts:signUp", apiKey, { email: correo, password: contrasena, returnSecureToken: true });
  return sesionDe(correo, apiKey, d);
}

/** Guarda en el dispositivo una sesión obtenida aparte (por ejemplo, al crear la propia cuenta). */
export function usarSesion(s: SesionNube): void {
  guardarSesion(s);
}

export async function cambiarContrasena(s: SesionNube, nueva: string): Promise<void> {
  const token = await tokenVigente(s);
  const d = await llamarAuth("accounts:update", s.apiKey, { idToken: token, password: nueva, returnSecureToken: true });
  Object.assign(s, sesionDe(s.correo, s.apiKey, d));
  guardarSesion(s);
}

export async function recuperarContrasena(correo: string, apiKey: string): Promise<void> {
  await llamarAuth("accounts:sendOobCode", apiKey, { requestType: "PASSWORD_RESET", email: correo });
}

export function cerrarSesion() {
  guardarSesion(null);
}

/** Token vigente para la base de datos; lo renueva cuando está por vencer. */
export async function tokenVigente(s: SesionNube): Promise<string> {
  if (s.idToken && s.vence && Date.now() < s.vence) return s.idToken;
  const r = await fetch(`${TOKEN}?key=${encodeURIComponent(s.apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(s.refreshToken)}`,
  });
  const d = await r.json().catch(() => ({}));
  // 400 con estos códigos: la sesión ya no sirve (cambiaron la contraseña, desactivaron o borraron la cuenta).
  // Otro error (sin señal, Google caído) no cierra la sesión: se vuelve a intentar después.
  const codigo = String(d?.error?.message || "");
  if (!r.ok && /TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND|INVALID_GRANT_TYPE|PROJECT_NUMBER_MISMATCH/.test(codigo))
    throw new Error("La sesión venció; vuelve a iniciar sesión.");
  if (!r.ok) throw new Error("No se pudo renovar la sesión (" + (codigo || r.status) + "). Se intentará de nuevo.");
  s.idToken = d.id_token;
  s.refreshToken = d.refresh_token || s.refreshToken;
  s.vence = Date.now() + (Number(d.expires_in) || 3600) * 1000 - 60_000;
  s.uid = s.uid || d.user_id || uidDeToken(d.id_token);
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
    /** Dónde viven los datos: "montenegro_suite" (administrador) o "equipo/datos/<uid>" (colaborador) */
    readonly ruta: string = RUTA,
  ) {}

  /** Dirección REST de una ruta, con el permiso de la sesión si hay. */
  async dir(ruta: string): Promise<string> {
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
    return this.pedir(this.ruta) as Promise<Record<string, unknown> | null>;
  }

  leerClave(clave: string) {
    return this.pedir(`${this.ruta}/${clave}`);
  }

  async escribirClave(clave: string, valor: unknown): Promise<void> {
    await this.poner(`${this.ruta}/${clave}`, valor);
  }

  async escribirTodo(estado: Record<string, unknown>): Promise<void> {
    await this.poner(this.ruta, estado);
  }

  /** Lee cualquier ruta de la base (equipo/agenda, estatus/…). */
  leer(ruta: string): Promise<unknown> {
    return this.pedir(ruta);
  }

  async poner(ruta: string, valor: unknown): Promise<void> {
    await this.pedir(ruta, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(valor ?? null) });
  }

  async borrar(ruta: string): Promise<void> {
    await this.pedir(ruta, { method: "DELETE" });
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
      const fuente = new EventSource(await this.dir(this.ruta));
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

/**
 * Escucha una ruta pequeña (agenda compartida, solicitudes): en cada aviso de cambio vuelve a leerla completa.
 * Si el canal en vivo falla, la revisa cada minuto. Devuelve una función para dejar de escuchar.
 */
export function escucharRuta(cliente: ClienteNube, ruta: string, alCambiar: (valor: unknown) => void, alError?: (e: Error) => void): () => void {
  let activo = true;
  let fuente: EventSource | null = null;
  let sondeo: ReturnType<typeof setInterval> | null = null;
  let espera: ReturnType<typeof setTimeout> | null = null;
  const leer = () => {
    if (!activo) return;
    cliente.leer(ruta).then((v) => activo && alCambiar(v)).catch((e) => activo && alError?.(e as Error));
  };
  const leerPronto = () => {
    if (espera) clearTimeout(espera);
    espera = setTimeout(leer, 250);
  };
  const iniciarSondeo = () => {
    if (!sondeo) sondeo = setInterval(leer, 60_000);
  };
  leer();
  (async () => {
    if (typeof EventSource === "undefined") return iniciarSondeo();
    try {
      const t = await cliente.dir(ruta);
      if (!activo) return;
      const f = new EventSource(t);
      fuente = f;
      f.addEventListener("put", leerPronto);
      f.addEventListener("patch", leerPronto);
      f.addEventListener("auth_revoked", () => {
        f.close();
        iniciarSondeo();
      });
      f.addEventListener("cancel", () => {
        f.close();
        iniciarSondeo();
      });
      f.onerror = () => {
        if (f.readyState === EventSource.CLOSED) iniciarSondeo();
      };
    } catch {
      iniciarSondeo();
    }
  })();
  return () => {
    activo = false;
    fuente?.close();
    if (sondeo) clearInterval(sondeo);
    if (espera) clearTimeout(espera);
  };
}

export class ErrorNube extends Error {
  constructor(
    readonly tipo: "permiso" | "red",
    mensaje: string,
  ) {
    super(mensaje);
  }
}
