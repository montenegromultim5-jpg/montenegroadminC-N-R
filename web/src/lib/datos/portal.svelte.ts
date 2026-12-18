// Portal de clientes: cada contrato y cada nota lleva un código; con él, el QR impreso abre una página
// donde el cliente ve en qué va su trabajo. Aquí se arma lo que se publica en "estatus/<código>"
// (solo lo necesario: primer nombre, etapa, lo que incluye y, si quieres, lo pagado y lo que falta).
import { estadoDeuda, pagosDe } from "../dominio/contratos";
import { num } from "../dominio/dinero";
import { totalesNota } from "../dominio/notas";
import { FIREBASE_URL_DEFAULT } from "../dominio/predeterminados";
import { extraerPuntosDeTexto } from "../dominio/puntos";
import { primerNombre } from "../dominio/texto";
import type { Config, Evento, Nota } from "../dominio/tipos";
import { almacen, tocar } from "./almacen.svelte";
import { R_ESTATUS } from "./cuenta";
import { huella } from "./mezcla";

/** Página pública de estatus (GitHub Pages). Se puede cambiar en Ajustes > Portal de clientes. */
export const PAGINA_ESTATUS_DEFAULT = "https://montenegromultim5-jpg.github.io/montenegroadminC-N-R/estatus/";

const ALFABETO = "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";

/** Código al azar de 10 letras y números (sin 0/O ni 1/l/I, para que no se confundan). */
export function codigoNuevo(largo = 10): string {
  const n = new Uint32Array(largo);
  crypto.getRandomValues(n);
  return Array.from(n, (x) => ALFABETO[x % ALFABETO.length]).join("");
}

export const PASOS_CONTRATO: { id: string; nombre: string; detalle: string }[] = [
  { id: "pendiente", nombre: "Fecha apartada", detalle: "Tu fecha está reservada. Después del evento empezamos a trabajar tu material." },
  { id: "proceso", nombre: "En edición", detalle: "Estamos editando tus fotos y tu video." },
  { id: "seleccion", nombre: "Selección de fotos", detalle: "Es momento de elegir tus fotos favoritas." },
  { id: "listo", nombre: "Listo para entregar", detalle: "Tu material está terminado. Te contactamos para la entrega." },
  { id: "entregado", nombre: "Entregado", detalle: "Ya tienes tu material. ¡Gracias por tu confianza!" },
];

export const PASOS_NOTA: { id: string; nombre: string; detalle: string }[] = [
  { id: "pendiente", nombre: "Pedido recibido", detalle: "Recibimos tu pedido." },
  { id: "proceso", nombre: "En proceso", detalle: "Estamos trabajando en tu pedido." },
  { id: "listo", nombre: "Listo para recoger", detalle: "Tu pedido está listo. Puedes pasar por él." },
  { id: "entregado", nombre: "Entregado", detalle: "Ya recogiste tu pedido. ¡Gracias por tu compra!" },
];

/** Lo que se publica para el cliente (y lo que lee la página de estatus). */
export interface EstatusPublico {
  v: 1;
  /** uid de la cuenta que lo publicó ("" sin cuentas) */
  de: string;
  tipo: "contrato" | "nota";
  negocio: string;
  tel: string;
  cliente: string;
  titulo: string;
  folio?: string;
  fecha: string;
  sesion?: string;
  horaSesion?: string;
  paso: number;
  pasos: [string, string][];
  entregado?: string;
  incluye?: { foto: string[]; video: string[] };
  productos?: { c: number; d: string }[];
  dinero?: { total: number; pagado: number; resta: number; pagos?: { f: string; m: number }[] };
  act: number;
}

export function telefonoNegocio(config: Config): string {
  return (String(config.contacto || "").match(/\d{10}/) || [""])[0];
}

function nombreCliente(n: string | undefined): string {
  const t = primerNombre(n);
  return /^(cliente|mostrador)$/i.test(t) ? "" : t;
}

export function estatusDeContrato(ev: Evento, config: Config, de: string): EstatusPublico {
  const paso = Math.max(0, PASOS_CONTRATO.findIndex((p) => p.id === (ev.estadoMaterial || "pendiente")));
  const puntos = extraerPuntosDeTexto(ev.detalles || "");
  const e: EstatusPublico = {
    v: 1,
    de,
    tipo: "contrato",
    negocio: config.negocio || "",
    tel: telefonoNegocio(config),
    cliente: nombreCliente(ev.cliente),
    titulo: ev.paqueteNombre || "Tu evento",
    fecha: ev.fecha || "",
    paso,
    pasos: PASOS_CONTRATO.map((p) => [p.nombre, p.detalle]),
    incluye: { foto: puntos.filter((p) => p.cat === "FOTO").map((p) => p.texto), video: puntos.filter((p) => p.cat === "VIDEO").map((p) => p.texto) },
    act: num(ev._mod),
  };
  if (ev.fechaSesion) {
    e.sesion = ev.fechaSesion;
    if (ev.horaSesion) e.horaSesion = ev.horaSesion;
  }
  if (ev.estadoMaterial === "entregado" && ev.fechaEntregado) e.entregado = ev.fechaEntregado;
  if (config.portalSaldo !== false) {
    const d = estadoDeuda(ev);
    const pagos = pagosDe(ev).filter((p) => num(p.monto) > 0).map((p) => ({ f: p.fecha || "", m: num(p.monto) }));
    const pagado = pagos.reduce((s, p) => s + p.m, 0);
    e.dinero = { total: num(ev.total), pagado, resta: ev.estadoMaterial === "entregado" ? Math.max(0, num(ev.total) - pagado) : d.deudaBase, pagos };
  }
  return e;
}

export function estatusDeNota(n: Nota, config: Config, de: string): EstatusPublico {
  const paso = Math.max(0, PASOS_NOTA.findIndex((p) => p.id === (n.estado || "pendiente")));
  const e: EstatusPublico = {
    v: 1,
    de,
    tipo: "nota",
    negocio: config.negocio || "",
    tel: telefonoNegocio(config),
    cliente: nombreCliente(n.cliente),
    titulo: `Nota ${n.folio}`,
    folio: n.folio,
    fecha: n.fecha || "",
    paso,
    pasos: PASOS_NOTA.map((p) => [p.nombre, p.detalle]),
    productos: (n.items || []).filter((it) => String(it.desc || "").trim()).map((it) => ({ c: num(it.cant) || 1, d: String(it.desc).trim() })),
    act: num(n._mod),
  };
  if (n.estado === "entregado" && n.fechaEntregado) e.entregado = n.fechaEntregado;
  if (config.portalSaldo !== false) {
    const t = totalesNota(n.items, n.descuento, n.anticipo);
    e.dinero = { total: t.total, pagado: t.anticipo, resta: t.saldo };
  }
  return e;
}

// ---------------- Dónde está la página y la base ----------------

/** La dirección de la base conectada (o "" si este dispositivo trabaja sin nube). */
export function servidorActual(): string {
  return almacen.nube.url || "";
}

/** ¿Se imprime el QR? Solo con el portal encendido y con la nube conectada (si no, el QR no llevaría a nada). */
export function portalActivo(): boolean {
  return almacen.estado.config.portalClientes !== false && Boolean(servidorActual());
}

export function paginaEstatus(config: Config): string {
  const propia = String(config.paginaEstatus || "").trim();
  if (/^https?:\/\//i.test(propia)) return propia.endsWith("/") || propia.includes("?") || /\.html?$/i.test(propia) ? propia : propia + "/";
  // Abierta desde GitHub Pages: la página de estatus está junto a esta
  if (typeof location !== "undefined" && /\.github\.io$/i.test(location.hostname)) {
    return location.origin + location.pathname.replace(/[^/]*$/, "") + "estatus/";
  }
  return PAGINA_ESTATUS_DEFAULT;
}

/** Dirección que va en el QR. Si la base no es la de siempre, se agrega cuál es. */
export function urlEstatus(codigo: string, config: Config = almacen.estado.config, servidor = servidorActual()): string {
  let extra = "";
  try {
    const host = new URL(servidor).host;
    if (host && host !== new URL(FIREBASE_URL_DEFAULT).host) extra = "&b=" + encodeURIComponent(host);
  } catch {
    /* sin servidor: el QR usa la base de siempre */
  }
  const pagina = paginaEstatus(config);
  return `${pagina}${pagina.includes("?") ? "&" : "?"}c=${codigo}${extra}`;
}

// ---------------- Códigos y publicación ----------------

type Tipo = "contrato" | "nota";

function registro(tipo: Tipo, id: string): Evento | Nota | undefined {
  return tipo === "contrato" ? almacen.estado.eventos.find((e) => e.id === id) : almacen.estado.notasGuardadas.find((n) => n.id === id);
}

/** Da un código al contrato o nota (si no tenía) y lo regresa. "" si el portal está apagado. */
export function asegurarCodigo(tipo: Tipo, id: string): string {
  if (!portalActivo()) return "";
  const r = registro(tipo, id);
  if (!r) return "";
  if (!r.codigoCliente) {
    r.codigoCliente = codigoNuevo();
    tocar(r);
    almacen.guardar();
  }
  return r.codigoCliente as string;
}

interface Publicado {
  /** id del contrato o nota */
  id: string;
  t: Tipo;
  h: string;
}

class Portal {
  /** Último problema al publicar (por ejemplo, permisos) */
  error = $state("");
  publicados = $state(0);
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private trabajando = false;
  private otraVez = false;

  private llave(): string {
    return "montenegro_v2_estatus_" + (almacen.cuenta?.uid || "local");
  }

  private leerMapa(): Record<string, Publicado> {
    try {
      return JSON.parse(localStorage.getItem(this.llave()) || "{}") || {};
    } catch {
      return {};
    }
  }

  private guardarMapa(m: Record<string, Publicado>): void {
    try {
      localStorage.setItem(this.llave(), JSON.stringify(m));
    } catch {
      /* sin espacio: se volverá a publicar después */
    }
  }

  programar(espera = 2000): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => void this.publicar(), espera);
  }

  /** Publica lo que cambió desde la última vez y quita lo que ya no existe. */
  async publicar(): Promise<void> {
    const cliente = almacen.clienteNube();
    if (!cliente || almacen.estado.config.portalClientes === false) return;
    if (this.trabajando) {
      this.otraVez = true;
      return;
    }
    this.trabajando = true;
    const mapa = this.leerMapa();
    try {
      const config = almacen.estado.config;
      const de = almacen.cuenta?.uid || "";
      // Si un contrato perdió su código (por ejemplo, lo editó la versión anterior), se le regresa el mismo
      const porId = new Map(Object.entries(mapa).map(([codigo, p]) => [p.t + ":" + p.id, codigo]));
      let regresados = false;
      for (const [t, lista] of [["contrato", almacen.estado.eventos], ["nota", almacen.estado.notasGuardadas]] as const) {
        for (const r of lista as (Evento | Nota)[]) {
          const anterior = porId.get(t + ":" + r.id);
          if (!r.codigoCliente && anterior) {
            r.codigoCliente = anterior;
            regresados = true;
          }
        }
      }
      if (regresados) almacen.guardar();

      const vivos = new Map<string, { snap: EstatusPublico; id: string; t: Tipo }>();
      for (const ev of almacen.estado.eventos) if (ev.codigoCliente) vivos.set(ev.codigoCliente, { snap: estatusDeContrato(ev, config, de), id: ev.id, t: "contrato" });
      for (const n of almacen.estado.notasGuardadas) if (n.codigoCliente) vivos.set(n.codigoCliente, { snap: estatusDeNota(n, config, de), id: n.id, t: "nota" });

      for (const [codigo, v] of vivos) {
        const h = huella(v.snap);
        if (mapa[codigo]?.h === h) continue;
        await cliente.poner(`${R_ESTATUS}/${codigo}`, v.snap);
        mapa[codigo] = { id: v.id, t: v.t, h };
        this.guardarMapa(mapa);
      }
      for (const codigo of Object.keys(mapa)) {
        if (vivos.has(codigo)) continue;
        if (registro(mapa[codigo].t, mapa[codigo].id)) continue; // el registro existe: se le regresará su código
        await cliente.borrar(`${R_ESTATUS}/${codigo}`);
        delete mapa[codigo];
        this.guardarMapa(mapa);
      }
      this.error = "";
      this.publicados = vivos.size;
    } catch (e) {
      this.guardarMapa(mapa);
      this.error = (e as Error).message || "No se pudo publicar el estatus.";
      this.programar(60_000);
    } finally {
      this.trabajando = false;
      if (this.otraVez) {
        this.otraVez = false;
        this.programar(500);
      }
    }
  }

  /** Al cambiar de cuenta o de base, todo se vuelve a publicar. */
  olvidar(): void {
    try {
      localStorage.removeItem(this.llave());
    } catch {
      /* nada */
    }
  }
}

export const portal = new Portal();
