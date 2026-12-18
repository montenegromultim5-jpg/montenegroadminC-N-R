// Almacén central: el estado vive aquí, se guarda en el dispositivo (misma llave que la versión anterior)
// y se sincroniza con Firebase por clave y por registro.
import { normalizarClave, normalizarEstado } from "../dominio/normalizar";
import type { Cuenta } from "./cuenta";
import { estadoInicial, FIREBASE_URL_DEFAULT } from "../dominio/predeterminados";
import type { Estado } from "../dominio/tipos";
import { baseDesde, clavesCambiadas, huella, huellaDeClave, mezclarClave, type Base } from "./mezcla";
import { ClienteNube, ErrorNube, RUTA, leerConfigNube, sesionGuardada, tokenVigente, type EventoNube } from "./nube";

export const LLAVE_DATOS = "montenegro_multimedia_v5";
const LLAVES_VIEJAS = ["montenegro_multimedia_v4", "montenegro_multimedia_v3"];
const LLAVE_NUBE = "montenegro_firebase_raw";
const LLAVE_BASE = "montenegro_v2_base_sync";
/** Marca de "Desconectar este dispositivo": así no se vuelve a conectar solo al abrir la app */
export const LLAVE_SIN_NUBE = "montenegro_v2_sin_nube";

export type EstadoNube = "local" | "conectando" | "en-linea" | "sincronizando" | "sin-conexion" | "error";

function leerLS(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function escribirLS(k: string, v: string): boolean {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
}

export class Almacen {
  estado = $state<Estado>(estadoInicial());
  nube = $state<{ estado: EstadoNube; detalle: string; ultima: number; url: string }>({ estado: "local", detalle: "Solo en este dispositivo", ultima: 0, url: "" });
  /** Error al guardar en el dispositivo (por ejemplo, almacenamiento lleno) */
  errorGuardado = $state("");
  /** Cambia cada vez que el estado cambia (para que las vistas derivadas se recalculen) */
  version = $state(0);
  /** Cuenta con la que se entró (null = panel sin cuentas, como antes) */
  cuenta = $state<Cuenta | null>(null);
  /** Sube cada vez que se abre una conexión nueva con la nube (para que el calendario compartido y el portal arranquen) */
  conexiones = $state(0);
  /** La base empezó a pedir cuenta y este dispositivo no ha entrado */
  pideCuenta = $state(false);

  // Dónde se guardan los datos: los del administrador en el lugar de siempre; los de cada colaborador aparte
  private llaveDatos = LLAVE_DATOS;
  private llaveBase = LLAVE_BASE;
  private ruta = RUTA;

  private base: Base | null = null;
  private cliente: ClienteNube | null = null;
  private temporizadorGuardar: ReturnType<typeof setTimeout> | null = null;
  private temporizadorSubir: ReturnType<typeof setTimeout> | null = null;
  private subiendo = false;
  private pendienteSubir = false;

  /** Elige de quién son los datos que se cargan (llamar antes de cargar()). */
  usarCuenta(c: Cuenta | null): void {
    this.cuenta = c;
    if (c?.rol === "colaborador") {
      this.llaveDatos = `montenegro_colab_${c.uid}`;
      this.llaveBase = `montenegro_v2_base_sync_${c.uid}`;
      this.ruta = `equipo/datos/${c.uid}`;
    } else {
      this.llaveDatos = LLAVE_DATOS;
      this.llaveBase = LLAVE_BASE;
      this.ruta = RUTA;
    }
  }

  /** Lee los datos guardados en el dispositivo (de cualquier versión). */
  cargar(): void {
    const colaborador = this.cuenta?.rol === "colaborador";
    let crudo: string | null = leerLS(this.llaveDatos);
    if (!colaborador) for (const k of LLAVES_VIEJAS) crudo = crudo || leerLS(k);
    try {
      this.estado = normalizarEstado(crudo ? JSON.parse(crudo) : null);
    } catch {
      this.estado = estadoInicial();
    }
    if (colaborador && !crudo && this.cuenta) {
      // Primera vez de un colaborador: empieza con los paquetes y textos de siempre, a su nombre
      this.estado.config.representante = this.cuenta.nombre;
      this.estado.config.contacto = this.cuenta.correo;
      if (this.cuenta.negocio) this.estado.config.negocio = this.cuenta.negocio;
    }
    try {
      this.base = JSON.parse(leerLS(this.llaveBase) || "null");
    } catch {
      this.base = null;
    }
  }

  /** Cliente de la nube conectado ahora (para el calendario compartido y el portal de clientes). */
  clienteNube(): ClienteNube | null {
    return this.nube.estado === "local" ? null : this.cliente;
  }

  /** Copia simple del estado (sin la reactividad de Svelte). */
  instantanea(): Estado {
    return $state.snapshot(this.estado) as Estado;
  }

  /** Llamar después de cada cambio: guarda en el dispositivo y programa la subida a la nube. */
  guardar(): void {
    this.version++;
    if (this.temporizadorGuardar) clearTimeout(this.temporizadorGuardar);
    this.temporizadorGuardar = setTimeout(() => this.guardarYa(), 250);
    this.programarSubida();
  }

  guardarYa(): void {
    if (this.temporizadorGuardar) clearTimeout(this.temporizadorGuardar);
    this.temporizadorGuardar = null;
    const ok = escribirLS(this.llaveDatos, JSON.stringify(this.instantanea()));
    this.errorGuardado = ok ? "" : "No se pudo guardar en este dispositivo: el almacenamiento está lleno. Descarga un respaldo y borra fotos de marcos que no uses.";
  }

  /** Reemplaza todo el estado (al importar un respaldo). */
  reemplazar(nuevo: unknown): void {
    this.estado = normalizarEstado(nuevo);
    this.guardar();
  }

  // ---------------- Nube ----------------

  textoNube(): string {
    // Con cuenta, la base es la de la cuenta; sin cuenta, la que se haya configurado
    if (this.cuenta) return this.cuenta.servidor;
    return this.estado.config.firebaseRawInput || leerLS(LLAVE_NUBE) || FIREBASE_URL_DEFAULT;
  }

  /** Al abrir la app: se conecta a la nube guardada, salvo que este dispositivo se haya desconectado. */
  iniciarNube(): void {
    if (!this.cuenta && leerLS(LLAVE_SIN_NUBE) === "1") return;
    void this.conectar();
  }

  async conectar(texto = this.textoNube()): Promise<void> {
    try {
      localStorage.removeItem(LLAVE_SIN_NUBE);
    } catch {
      /* sin almacenamiento */
    }
    const cfg = leerConfigNube(texto);
    this.cliente?.detener();
    this.cliente = null;
    if (!cfg) {
      this.nube = { estado: "local", detalle: "Solo en este dispositivo", ultima: 0, url: "" };
      return;
    }
    if (!this.cuenta) {
      this.estado.config.firebaseRawInput = texto.trim();
      escribirLS(LLAVE_NUBE, texto.trim());
    }
    const sesion = sesionGuardada();
    const cliente = new ClienteNube(cfg.url, async () => (sesion ? tokenVigente(sesion) : null), this.ruta);
    this.cliente = cliente;
    this.nube = { ...this.nube, estado: "conectando", detalle: "Conectando con la nube…", url: cfg.url };
    try {
      const remoto = await cliente.leerTodo();
      if (this.cliente !== cliente) return;
      if (remoto && typeof remoto === "object" && Object.keys(remoto).length > 0) {
        if (!this.base) {
          // Primera vez en este dispositivo: se adopta lo de la nube (como hacía la versión anterior)
          const local = this.instantanea() as Record<string, unknown>;
          this.estado = normalizarEstado({ ...local, ...remoto, config: { ...(local.config as object), ...((remoto.config as object) || {}), ...(this.cuenta ? {} : { firebaseRawInput: texto.trim() }) } });
          this.base = baseDesde(Object.fromEntries(Object.keys(remoto).map((k) => [k, normalizarClave(k, remoto[k])])));
        } else {
          this.aplicarRemoto(remoto, true);
        }
        this.guardarBase();
        this.guardarYa();
        this.version++;
      } else {
        await cliente.escribirTodo({ ...(this.instantanea() as Record<string, unknown>), updatedAt: Date.now() });
        this.base = baseDesde(this.instantanea() as Record<string, unknown>);
        this.guardarBase();
      }
      this.nube = { ...this.nube, estado: "en-linea", detalle: "Sincronizado", ultima: Date.now() };
      this.pideCuenta = false;
      this.conexiones++;
      await cliente.escuchar(
        (e) => this.alCambiarRemoto(e),
        (enVivo, error) => {
          if (this.cliente !== cliente) return;
          if (enVivo && this.nube.estado !== "sincronizando") this.nube = { ...this.nube, estado: "en-linea", detalle: "Sincronizado" };
          else if (!enVivo) this.nube = { ...this.nube, estado: "sin-conexion", detalle: error || "Sin conexión" };
        },
      );
      this.programarSubida(0);
    } catch (e) {
      if (this.cliente !== cliente) return;
      const permiso = e instanceof ErrorNube && e.tipo === "permiso";
      this.nube = { ...this.nube, estado: permiso ? "error" : "sin-conexion", detalle: permiso ? (e as Error).message : "Sin conexión con la nube; tus cambios se guardan aquí y se subirán después." };
      // Sin cuenta y la base ya no deja entrar: ahora pide correo y contraseña
      if (permiso && !sesion) this.pideCuenta = true;
      if (!permiso) setTimeout(() => this.cliente === cliente && this.conectar(texto), 60_000);
    }
  }

  /** Deja de sincronizar sin cambiar nada guardado (al pasar a la pantalla de entrada). */
  detenerNube(): void {
    this.cliente?.detener();
    this.cliente = null;
    this.nube = { estado: "local", detalle: "Solo en este dispositivo", ultima: 0, url: "" };
  }

  /** ¿Este dispositivo ya tiene datos guardados del panel? */
  hayDatosLocales(): boolean {
    return [LLAVE_DATOS, ...LLAVES_VIEJAS].some((k) => Boolean(leerLS(k)));
  }

  desconectar(): void {
    this.cliente?.detener();
    this.cliente = null;
    this.estado.config.firebaseRawInput = "";
    try {
      localStorage.removeItem(LLAVE_NUBE);
    } catch {
      /* nada */
    }
    escribirLS(LLAVE_SIN_NUBE, "1");
    this.nube = { estado: "local", detalle: "Solo en este dispositivo", ultima: 0, url: "" };
    this.guardar();
  }

  private guardarBase() {
    if (this.base) escribirLS(this.llaveBase, JSON.stringify(this.base));
  }

  private alCambiarRemoto(e: EventoNube): void {
    if (!this.base) return;
    const segmentos = e.ruta.split("/").filter(Boolean);
    if (segmentos.length === 0) {
      if (!e.datos || typeof e.datos !== "object") return;
      this.aplicarRemoto(e.datos as Record<string, unknown>, e.tipo === "put");
    } else if (segmentos.length === 1) {
      this.aplicarRemoto({ [segmentos[0]]: e.datos }, false);
    } else {
      // Cambió algo más adentro de una clave: se vuelve a leer la clave completa
      const clave = segmentos[0];
      this.cliente?.leerClave(clave).then((v) => this.aplicarRemoto({ [clave]: v }, false)).catch(() => {});
    }
    this.nube = { ...this.nube, ultima: Date.now() };
  }

  /** Mezcla lo que llegó de la nube con lo de este dispositivo, clave por clave. */
  private aplicarRemoto(remoto: Record<string, unknown>, completo: boolean): void {
    if (!this.base) return;
    const local = this.estado as unknown as Record<string, unknown>;
    let cambio = false;
    let hayQueSubir = false;
    const claves = completo ? new Set([...Object.keys(remoto), ...Object.keys(this.base)]) : new Set(Object.keys(remoto));
    for (const k of claves) {
      if (k === "updatedAt") continue;
      if (remoto[k] === undefined) continue;
      // Firebase puede devolver listas como objetos: se normaliza antes de comparar
      const valorRemoto = normalizarClave(k, remoto[k]);
      if (this.base[k] && huella(valorRemoto) === this.base[k].todo) continue; // la nube no cambió esta clave
      const actual = $state.snapshot(local[k]);
      const mezclado = mezclarClave(k, this.base[k], actual, valorRemoto);
      this.base[k] = huellaDeClave(k, valorRemoto);
      if (huella(mezclado) !== huella(actual)) {
        local[k] = mezclado;
        cambio = true;
      }
      if (huella(mezclado) !== huella(valorRemoto)) hayQueSubir = true;
    }
    if (cambio) {
      this.version++;
      this.guardarYa();
    }
    this.guardarBase();
    if (hayQueSubir) this.programarSubida();
  }

  private programarSubida(espera = 800): void {
    if (!this.cliente || !this.base) return;
    if (this.temporizadorSubir) clearTimeout(this.temporizadorSubir);
    this.temporizadorSubir = setTimeout(() => this.subir(), espera);
  }

  /** Sube a la nube las claves que cambiaron aquí, mezclándolas antes con lo que haya allá. */
  private async subir(): Promise<void> {
    const cliente = this.cliente;
    if (!cliente || !this.base) return;
    if (this.subiendo) {
      this.pendienteSubir = true;
      return;
    }
    const snap = this.instantanea() as Record<string, unknown>;
    const claves = clavesCambiadas(snap, this.base);
    if (claves.length === 0) return;
    this.subiendo = true;
    this.nube = { ...this.nube, estado: "sincronizando", detalle: "Subiendo cambios…" };
    try {
      for (const k of claves) {
        const remoto = normalizarClave(k, await cliente.leerClave(k));
        const mezclado = mezclarClave(k, this.base[k], snap[k], remoto);
        await cliente.escribirClave(k, mezclado);
        this.base[k] = huellaDeClave(k, mezclado);
        const local = this.estado as unknown as Record<string, unknown>;
        // Si nadie tocó esta clave mientras se subía, se adopta la versión mezclada
        if (huella($state.snapshot(local[k])) === huella(snap[k]) && huella(mezclado) !== huella(snap[k])) {
          local[k] = mezclado;
          this.version++;
          this.guardarYa();
        }
      }
      await cliente.escribirClave("updatedAt", Date.now());
      this.guardarBase();
      this.nube = { ...this.nube, estado: "en-linea", detalle: "Sincronizado", ultima: Date.now() };
    } catch (e) {
      const permiso = e instanceof ErrorNube && e.tipo === "permiso";
      this.nube = {
        ...this.nube,
        estado: permiso ? "error" : "sin-conexion",
        detalle: permiso ? (e as Error).message : "Sin conexión: tus cambios están guardados aquí y se subirán al volver la señal.",
      };
      if (!permiso) setTimeout(() => this.programarSubida(0), 30_000);
    } finally {
      this.subiendo = false;
      if (this.pendienteSubir) {
        this.pendienteSubir = false;
        this.programarSubida(0);
      }
    }
  }
}

export const almacen = new Almacen();

/** Marca un registro como editado ahora (para resolver choques entre dispositivos). */
export function tocar<T extends object>(r: T): T {
  (r as { _mod?: number })._mod = Date.now();
  return r;
}
