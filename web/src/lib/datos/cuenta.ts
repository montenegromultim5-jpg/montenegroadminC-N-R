// Cuentas con correo y contraseña (Firebase Authentication): el administrador (tú) y tus colaboradores.
// Cada colaborador tiene sus propios datos (precios, paquetes, contratos) y comparte contigo solo el calendario.
import { FIREBASE_URL_DEFAULT } from "../dominio/predeterminados";
import { primerNombre } from "../dominio/texto";
import { ClienteNube, ErrorNube, cerrarSesion, crearCuenta, iniciarSesion, leerConfigNube, tokenVigente, usarSesion, type SesionNube } from "./nube";

export type Rol = "admin" | "colaborador";

export interface Cuenta {
  uid: string;
  correo: string;
  rol: Rol;
  /** Nombre de quien usa la cuenta */
  nombre: string;
  /** uid y nombre del administrador (para el calendario compartido y las autorizaciones) */
  adminUid: string;
  adminNombre: string;
  negocio: string;
  /** Base de datos a la que pertenece la cuenta */
  servidor: string;
}

export interface Miembro {
  nombre: string;
  correo: string;
  telefono?: string;
  activo: boolean;
  creado: number;
}

export interface DatosPublicos {
  apiKey: string;
  nombre?: string;
  negocio?: string;
}

// Rutas en la base de datos (ver reglas.ts)
export const R_ADMIN = "equipo/admin";
export const R_PUBLICO = "equipo/publico";
export const R_MIEMBROS = "equipo/miembros";
export const R_DATOS = "equipo/datos";
export const R_AGENDA = "equipo/agenda";
export const R_SOLICITUDES = "equipo/solicitudes";
export const R_ESTATUS = "estatus";

const LLAVE_CUENTA = "montenegro_v2_cuenta";
/** "cuenta": este dispositivo ya usa cuentas; al cerrar sesión se pide entrar otra vez. */
const LLAVE_ACCESO = "montenegro_v2_acceso";

function leerLS(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function escribirLS(k: string, v: string | null): void {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* sin almacenamiento */
  }
}

export function cuentaGuardada(sesionUid?: string): Cuenta | null {
  try {
    const c = JSON.parse(leerLS(LLAVE_CUENTA) || "null") as Cuenta | null;
    if (!c || !c.uid || !c.rol || !c.servidor) return null;
    if (sesionUid && c.uid !== sesionUid) return null;
    return c;
  } catch {
    return null;
  }
}

export function guardarCuenta(c: Cuenta | null): void {
  escribirLS(LLAVE_CUENTA, c ? JSON.stringify(c) : null);
}

export function dispositivoConCuentas(): boolean {
  return leerLS(LLAVE_ACCESO) === "cuenta";
}

/** "abierto": este dispositivo trabaja sin cuentas a propósito (no se revisa si la base las pide). */
export function dispositivoAbierto(): boolean {
  return leerLS(LLAVE_ACCESO) === "abierto";
}

export function marcarDispositivo(conCuentas: boolean): void {
  escribirLS(LLAVE_ACCESO, conCuentas ? "cuenta" : null);
}

/** Dirección de la base: acepta URL, bloque firebaseConfig o nombre del proyecto. */
export function servidorDe(texto: string | undefined): string {
  return leerConfigNube(texto || "")?.url || FIREBASE_URL_DEFAULT;
}

/** Lo que el administrador dejó público para que las cuentas puedan entrar (apiKey y nombre del negocio). */
export async function datosPublicos(servidor: string): Promise<DatosPublicos | null> {
  const v = (await new ClienteNube(servidor, async () => null).leer(R_PUBLICO)) as DatosPublicos | null;
  return v && typeof v.apiKey === "string" && v.apiKey ? v : null;
}

/** Entra desde la pantalla de inicio: comprueba la contraseña y averigua si es el administrador o un colaborador. */
export async function entrar(correo: string, contrasena: string, servidor: string, apiKeyExtra = ""): Promise<Cuenta> {
  let pub: DatosPublicos | null = null;
  try {
    pub = await datosPublicos(servidor);
  } catch (e) {
    if (!apiKeyExtra) throw new Error(/permiso|rechaz/i.test((e as Error).message) ? "La base no deja leer los datos de acceso. Revisa las reglas de Firebase." : "Sin conexión con la base. Revisa tu internet e intenta de nuevo.");
  }
  const apiKey = pub?.apiKey || apiKeyExtra;
  if (!apiKey) throw new Error("Esta base todavía no tiene cuentas. El administrador debe activarlas en Ajustes > Cuentas.");
  const s = await iniciarSesion(correo.trim(), contrasena, apiKey, false);
  const cuenta = await rolDe(s, servidor, pub);
  usarSesion(s);
  guardarCuenta(cuenta);
  marcarDispositivo(true);
  return cuenta;
}

/** Revisa qué es esta cuenta en la base (administrador, colaborador activo o nada). */
export async function rolDe(s: SesionNube, servidor: string, pub?: DatosPublicos | null): Promise<Cuenta> {
  const cliente = new ClienteNube(servidor, () => tokenVigente(s));
  const uid = s.uid || "";
  // Con las reglas nuevas, una cuenta que no es del panel (o desactivada) no puede leer quién es el administrador:
  // se sigue y abajo se le dice por qué no puede entrar.
  let admin = "";
  try {
    admin = String((await cliente.leer(R_ADMIN)) || "");
  } catch (e) {
    if (!(e instanceof ErrorNube) || e.tipo !== "permiso") throw e;
  }
  const base = { uid, correo: s.correo, servidor, adminUid: admin, adminNombre: primerNombre(pub?.nombre) || "el administrador", negocio: pub?.negocio || "" };
  if (admin && admin === uid) return { ...base, rol: "admin", nombre: pub?.nombre || s.correo };
  let m: Miembro | null = null;
  try {
    m = (await cliente.leer(`${R_MIEMBROS}/${uid}`)) as Miembro | null;
  } catch {
    m = null;
  }
  if (!m) throw new Error("Esta cuenta no pertenece a este panel. Pide al administrador que te dé de alta.");
  if (m.activo !== true) throw new Error("Tu cuenta está desactivada. Pide al administrador que la active.");
  return { ...base, rol: "colaborador", nombre: m.nombre || s.correo };
}

/**
 * Activa las cuentas en la base con esta sesión como administrador:
 * guarda su uid en equipo/admin y deja pública la apiKey para la pantalla de entrada.
 */
export async function activarComoAdmin(s: SesionNube, servidor: string, nombre: string, negocio: string): Promise<Cuenta> {
  const cliente = new ClienteNube(servidor, () => tokenVigente(s));
  const actual = String((await cliente.leer(R_ADMIN)) || "");
  if (actual && actual !== s.uid) throw new Error("Esta base ya tiene otro administrador. Entra con esa cuenta.");
  await cliente.poner(R_ADMIN, s.uid);
  await cliente.poner(R_PUBLICO, { apiKey: s.apiKey, nombre, negocio, v: 1 });
  const cuenta: Cuenta = { uid: s.uid || "", correo: s.correo, rol: "admin", nombre, adminUid: s.uid || "", adminNombre: primerNombre(nombre), negocio, servidor };
  usarSesion(s);
  guardarCuenta(cuenta);
  marcarDispositivo(true);
  return cuenta;
}

/** Crea la cuenta del administrador (o entra si ya existe con esa contraseña). */
export async function cuentaDeAdmin(correo: string, contrasena: string, apiKey: string, crear: boolean): Promise<SesionNube> {
  return crear ? crearCuenta(correo.trim(), contrasena, apiKey) : iniciarSesion(correo.trim(), contrasena, apiKey, false);
}

export function salir(): void {
  cerrarSesion();
  guardarCuenta(null);
  marcarDispositivo(true);
}

/** ¿La base ya rechaza a quien no tiene cuenta? true = protegida, false = abierta, null = no se pudo saber. */
export async function baseProtegida(servidor: string): Promise<boolean | null> {
  try {
    const r = await fetch(`${servidor}/montenegro_suite/config/negocio.json`, { cache: "no-store" });
    if (r.status === 401 || r.status === 403) return true;
    return r.ok ? false : null;
  } catch {
    return null;
  }
}

/** Contraseñas nuevas (tuya, de colaboradores o al cambiarla): 8 o más, con letras y números, y que no sean de las más usadas.
 *  Regresa "" si está bien, o el motivo. Las contraseñas que ya existen siguen sirviendo para entrar. */
export function problemaContrasena(c: string, correo = ""): string {
  if (c.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(c) || !/[0-9]/.test(c)) return "La contraseña debe llevar letras y números.";
  const n = c.toLowerCase();
  const comunes = ["12345678", "123456789", "1234567890", "password", "contraseña", "qwerty12", "abc12345", "montenegro", "fotografia", "fotos123", "admin123", "12345abc"];
  if (comunes.some((x) => n.includes(x)) || /^(.)\1+$/.test(n)) return "Esa contraseña es muy fácil de adivinar. Usa otra.";
  const usuario = correo.split("@")[0].toLowerCase();
  if (usuario.length >= 4 && n.includes(usuario)) return "La contraseña no debe llevar tu correo.";
  return "";
}

/** Contraseña fácil de dictar: dos palabras y cuatro números. */
export function contrasenaSugerida(): string {
  const palabras = ["foto", "video", "luz", "lente", "boda", "flash", "marco", "drone", "album", "toma", "enfoque", "retrato"];
  const n = new Uint32Array(3);
  crypto.getRandomValues(n);
  return `${palabras[n[0] % palabras.length]}-${palabras[n[1] % palabras.length]}-${1000 + (n[2] % 9000)}`;
}
