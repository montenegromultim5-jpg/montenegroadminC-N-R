// Qué se muestra al abrir: el panel o la pantalla de entrada (correo y contraseña).
//
// - Con sesión guardada: el panel de esa cuenta (también sin internet).
// - Dispositivo que ya usó cuentas y cerró sesión: la pantalla de entrada.
// - Sin cuentas todavía en la base: el panel como siempre (sin contraseña).
// - Si la base ya tiene cuentas, cualquier dispositivo sin sesión pasa a la pantalla de entrada.
import { almacen, LLAVE_SIN_NUBE } from "./almacen.svelte";
import { colaboracion } from "./colaboracion.svelte";
import { cuentaGuardada, datosPublicos, dispositivoAbierto, dispositivoConCuentas, guardarCuenta, rolDe, salir, servidorDe, type Cuenta, type DatosPublicos } from "./cuenta";
import { sesionGuardada, type SesionNube } from "./nube";

class Acceso {
  pantalla = $state<"entrar" | "app">("app");
  /** ¿La base ya tiene cuentas? null = todavía no se sabe (o sin señal) */
  hayCuentas = $state<boolean | null>(null);
  publico = $state<DatosPublicos | null>(null);
  /** Mensaje para la pantalla de entrada (por qué se pide entrar) */
  motivo = $state("");
}

export const acceso = new Acceso();

/** Revisa si la base ya tiene cuentas activadas (con límite de tiempo para no trabar el arranque). */
async function revisarServidor(servidor: string): Promise<boolean | null> {
  try {
    const pub = await Promise.race([datosPublicos(servidor), new Promise<never>((_, mal) => setTimeout(() => mal(new Error("tiempo")), 6000))]);
    acceso.publico = pub;
    return Boolean(pub);
  } catch {
    return null;
  }
}

export function pedirEntrada(motivo = ""): void {
  almacen.guardarYa();
  colaboracion.detener();
  almacen.detenerNube();
  acceso.motivo = motivo;
  acceso.pantalla = "entrar";
}

/** Arranque de la app (main.ts). */
export function arrancar(): void {
  const sesion = sesionGuardada();
  const cuenta = sesion ? cuentaGuardada(sesion.uid) : null;
  if (sesion && cuenta) {
    almacen.usarCuenta(cuenta);
    almacen.cargar();
    acceso.pantalla = "app";
    acceso.hayCuentas = true;
    setTimeout(() => {
      almacen.iniciarNube();
      void confirmarCuenta(sesion, cuenta);
    }, 300);
    return;
  }
  almacen.cargar();
  if (dispositivoConCuentas()) {
    acceso.pantalla = "entrar";
    void revisarServidor(servidorDe(almacen.textoNube())).then((h) => (acceso.hayCuentas = h));
    return;
  }
  if (dispositivoAbierto()) {
    acceso.pantalla = "app";
    setTimeout(() => almacen.iniciarNube(), 300);
    return;
  }
  // Sin decidir: con datos guardados se abre el panel (como siempre); un dispositivo nuevo espera en la entrada
  const conDatos = almacen.hayDatosLocales();
  acceso.pantalla = conDatos ? "app" : "entrar";
  if (conDatos) setTimeout(() => almacen.iniciarNube(), 300);
  void revisarServidor(servidorDe(almacen.textoNube())).then((hay) => {
    acceso.hayCuentas = hay;
    if (hay === true && acceso.pantalla === "app") pedirEntrada("Tu panel ya tiene cuentas: entra con tu correo y tu contraseña.");
    // todavía nadie activó cuentas: se abre el panel como siempre (sin red se queda la entrada con «Continuar sin cuenta»)
    else if (hay === false && acceso.pantalla === "entrar" && !dispositivoConCuentas()) continuarSinCuenta();
  });
}

/** Desde la entrada, sin cuenta: solo cuando la base todavía no tiene cuentas (o no se pudo saber). */
export function continuarSinCuenta(): void {
  if (acceso.hayCuentas === true) {
    try {
      localStorage.setItem(LLAVE_SIN_NUBE, "1");
    } catch {
      /* nada */
    }
  }
  acceso.motivo = "";
  acceso.pantalla = "app";
  almacen.iniciarNube();
}

/** Con internet, se confirma que la cuenta sigue activa (si el administrador la desactivó, se cierra la sesión). */
async function confirmarCuenta(s: SesionNube, c: Cuenta): Promise<void> {
  try {
    const pub = await datosPublicos(c.servidor).catch(() => null);
    const nueva = await rolDe(s, c.servidor, pub);
    if (nueva.rol !== c.rol) {
      guardarCuenta(nueva);
      location.reload();
      return;
    }
    if (nueva.nombre !== c.nombre || nueva.adminNombre !== c.adminNombre || nueva.negocio !== c.negocio) {
      guardarCuenta(nueva);
      almacen.cuenta = nueva;
    }
  } catch (e) {
    const m = (e as Error).message || "";
    if (/desactivada|no pertenece|venció/.test(m)) {
      salir();
      almacen.cuenta = null;
      pedirEntrada(m);
    }
  }
}

export function cerrarSesionYSalir(): void {
  almacen.guardarYa();
  salir();
  location.reload();
}
