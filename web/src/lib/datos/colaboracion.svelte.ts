// Calendario compartido entre el administrador y sus colaboradores, y autorizaciones.
// Cada cuenta publica solo qué días tiene ocupados (cuántos eventos y sesiones, sin datos de clientes).
// Un colaborador no puede registrar un evento el día que el administrador ya tiene uno:
// tiene que pedirle autorización, y el administrador la aprueba o la rechaza.
import { todasLasSesiones } from "../dominio/agenda";
import { fechaLocalISO, sumarDias } from "../dominio/fechas";
import { nuevoId, primerNombre } from "../dominio/texto";
import { almacen } from "./almacen.svelte";
import { R_AGENDA, R_MIEMBROS, R_SOLICITUDES, type Miembro, type Rol } from "./cuenta";
import { crearCuenta, escucharRuta, sesionGuardada, type ClienteNube } from "./nube";

export interface DiaOcupado {
  /** eventos (contratos) */
  e: number;
  /** sesiones de fotos */
  s: number;
}

export interface AgendaPersona {
  nombre: string;
  rol: Rol;
  dias: Record<string, DiaOcupado>;
}

export type EstadoSolicitud = "pendiente" | "aprobada" | "rechazada";

export interface Solicitud {
  id: string;
  uid: string;
  nombre: string;
  fecha: string;
  motivo: string;
  estado: EstadoSolicitud;
  creada: number;
  respondida?: number;
  respuesta?: string;
}

/** Cómo está una fecha para un colaborador frente a la agenda del administrador. */
export type EstadoFecha = "libre" | "ocupado" | "pendiente" | "aprobada" | "rechazada";

export interface OtroOcupado {
  uid: string;
  nombre: string;
  rol: Rol;
  e: number;
  s: number;
}

function normalizarAgenda(v: unknown): Record<string, AgendaPersona> {
  const salida: Record<string, AgendaPersona> = {};
  if (!v || typeof v !== "object") return salida;
  for (const [uid, p] of Object.entries(v as Record<string, Partial<AgendaPersona>>)) {
    if (!p || typeof p !== "object") continue;
    const dias: Record<string, DiaOcupado> = {};
    for (const [f, d] of Object.entries(p.dias || {})) dias[f] = { e: Number(d?.e) || 0, s: Number(d?.s) || 0 };
    salida[uid] = { nombre: String(p.nombre || ""), rol: p.rol === "admin" ? "admin" : "colaborador", dias };
  }
  return salida;
}

function aplanarSolicitudes(v: unknown, uidPropio: string | null): Solicitud[] {
  const lista: Solicitud[] = [];
  if (!v || typeof v !== "object") return lista;
  // El administrador lee todo (uid → id → solicitud); el colaborador, solo las suyas (id → solicitud)
  const grupos: [string, Record<string, Partial<Solicitud>>][] = uidPropio
    ? [[uidPropio, v as Record<string, Partial<Solicitud>>]]
    : Object.entries(v as Record<string, Record<string, Partial<Solicitud>>>);
  for (const [uid, grupo] of grupos) {
    if (!grupo || typeof grupo !== "object") continue;
    for (const [id, s] of Object.entries(grupo)) {
      if (!s || typeof s !== "object" || !s.fecha) continue;
      lista.push({
        id,
        uid,
        nombre: String(s.nombre || ""),
        fecha: String(s.fecha),
        motivo: String(s.motivo || ""),
        estado: s.estado === "aprobada" || s.estado === "rechazada" ? s.estado : "pendiente",
        creada: Number(s.creada) || 0,
        respondida: s.respondida ? Number(s.respondida) : undefined,
        respuesta: s.respuesta ? String(s.respuesta) : undefined,
      });
    }
  }
  return lista.sort((a, b) => b.creada - a.creada);
}

class Colaboracion {
  agenda = $state<Record<string, AgendaPersona>>({});
  solicitudes = $state<Solicitud[]>([]);
  miembros = $state<Record<string, Miembro>>({});
  /** Ya llegó la primera lectura de la agenda compartida */
  listo = $state(false);
  error = $state("");

  private cliente: ClienteNube | null = null;
  private paradas: (() => void)[] = [];
  private huellaAgenda = "";
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  /** Solicitudes ya vistas (para avisar solo de las nuevas) */
  private vistas = new Set<string>();
  alLlegar: ((s: Solicitud) => void) | null = null;

  get activo(): boolean {
    return Boolean(almacen.cuenta);
  }

  get esAdmin(): boolean {
    return almacen.cuenta?.rol === "admin";
  }

  /** Empieza a escuchar la agenda y las solicitudes (al conectar con la nube). */
  iniciar(cliente: ClienteNube): void {
    this.detener();
    const c = almacen.cuenta;
    if (!c) return;
    this.cliente = cliente;
    this.huellaAgenda = "";
    let primera = true;
    this.paradas.push(
      escucharRuta(
        cliente,
        R_AGENDA,
        (v) => {
          this.agenda = normalizarAgenda(v);
          this.listo = true;
          this.error = "";
        },
        (e) => (this.error = e.message),
      ),
    );
    this.paradas.push(
      escucharRuta(cliente, c.rol === "admin" ? R_SOLICITUDES : `${R_SOLICITUDES}/${c.uid}`, (v) => {
        const lista = aplanarSolicitudes(v, c.rol === "admin" ? null : c.uid);
        for (const s of lista) {
          const llave = `${s.uid}/${s.id}/${s.estado}`;
          if (!primera && !this.vistas.has(llave)) {
            const interesa = c.rol === "admin" ? s.estado === "pendiente" : s.estado !== "pendiente";
            if (interesa) this.alLlegar?.(s);
          }
          this.vistas.add(llave);
        }
        primera = false;
        this.solicitudes = lista;
      }),
    );
    if (c.rol === "admin") {
      this.paradas.push(escucharRuta(cliente, R_MIEMBROS, (v) => (this.miembros = (v && typeof v === "object" ? v : {}) as Record<string, Miembro>)));
    }
    this.programarAgenda(0);
  }

  detener(): void {
    for (const p of this.paradas) p();
    this.paradas = [];
    this.cliente = null;
  }

  // ---------------- Mis días ocupados ----------------

  private nombrePropio(): string {
    const c = almacen.cuenta;
    if (!c) return "";
    return primerNombre(c.rol === "admin" ? almacen.estado.config.representante || c.nombre : c.nombre) || c.correo;
  }

  diasPropios(): Record<string, DiaOcupado> {
    const desde = sumarDias(fechaLocalISO(), -7);
    const dias: Record<string, DiaOcupado> = {};
    const dia = (f: string) => (dias[f] ??= { e: 0, s: 0 });
    for (const ev of almacen.estado.eventos) if (ev.fecha && ev.fecha >= desde) dia(ev.fecha).e++;
    for (const s of todasLasSesiones(almacen.estado)) if (s.fecha >= desde) dia(s.fecha).s++;
    return dias;
  }

  programarAgenda(espera = 1500): void {
    if (!this.cliente) return;
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => void this.publicarAgenda(), espera);
  }

  async publicarAgenda(): Promise<void> {
    const c = almacen.cuenta;
    const cliente = this.cliente;
    if (!c || !cliente) return;
    const valor: AgendaPersona = { nombre: this.nombrePropio(), rol: c.rol, dias: this.diasPropios() };
    const h = JSON.stringify(valor);
    if (h === this.huellaAgenda) return;
    try {
      await cliente.poner(`${R_AGENDA}/${c.uid}`, valor);
      this.huellaAgenda = h;
      this.agenda = { ...this.agenda, [c.uid]: valor };
    } catch (e) {
      this.error = (e as Error).message;
      this.programarAgenda(60_000);
    }
  }

  // ---------------- Consultas ----------------

  /** Quién más tiene algo ese día (sin contarme a mí). */
  otrosEn(fecha: string): OtroOcupado[] {
    const yo = almacen.cuenta?.uid;
    const lista: OtroOcupado[] = [];
    for (const [uid, p] of Object.entries(this.agenda)) {
      if (uid === yo) continue;
      const d = p.dias[fecha];
      if (d && (d.e > 0 || d.s > 0)) lista.push({ uid, nombre: p.nombre || (p.rol === "admin" ? "Administrador" : "Colaborador"), rol: p.rol, e: d.e, s: d.s });
    }
    return lista.sort((a, b) => (a.rol === "admin" ? -1 : b.rol === "admin" ? 1 : a.nombre.localeCompare(b.nombre)));
  }

  /** Días del mes "AAAA-MM" que otros tienen ocupados (para marcarlos en el calendario). */
  ocupadosDelMes(ym: string): Map<string, OtroOcupado[]> {
    const m = new Map<string, OtroOcupado[]>();
    const yo = almacen.cuenta?.uid;
    for (const [uid, p] of Object.entries(this.agenda)) {
      if (uid === yo) continue;
      for (const [f, d] of Object.entries(p.dias)) {
        if (!f.startsWith(ym) || (d.e === 0 && d.s === 0)) continue;
        if (!m.has(f)) m.set(f, []);
        m.get(f)!.push({ uid, nombre: p.nombre, rol: p.rol, e: d.e, s: d.s });
      }
    }
    return m;
  }

  nombreAdmin(): string {
    const c = almacen.cuenta;
    if (!c) return "";
    return this.agenda[c.adminUid]?.nombre || c.adminNombre || "el administrador";
  }

  /** Para un colaborador: si el administrador tiene evento ese día y qué pasó con su autorización. */
  estadoFecha(fecha: string): EstadoFecha {
    const c = almacen.cuenta;
    if (!c || c.rol === "admin" || !fecha) return "libre";
    const eventosAdmin = this.agenda[c.adminUid]?.dias[fecha]?.e || 0;
    if (eventosAdmin === 0) return "libre";
    const delDia = this.solicitudes.filter((s) => s.fecha === fecha);
    if (delDia.some((s) => s.estado === "aprobada")) return "aprobada";
    return delDia[0]?.estado ?? "ocupado";
  }

  /** Igual que estadoFecha, pero antes vuelve a leer la agenda del administrador y mis solicitudes. */
  async revisarFecha(fecha: string): Promise<EstadoFecha> {
    const c = almacen.cuenta;
    const cliente = this.cliente;
    if (!c || c.rol === "admin") return "libre";
    if (cliente) {
      try {
        const [agendaAdmin, mias] = await Promise.all([cliente.leer(`${R_AGENDA}/${c.adminUid}`), cliente.leer(`${R_SOLICITUDES}/${c.uid}`)]);
        this.agenda = { ...this.agenda, ...normalizarAgenda({ [c.adminUid]: agendaAdmin }) };
        this.solicitudes = aplanarSolicitudes(mias, c.uid);
      } catch {
        /* sin señal: se usa lo último que se recibió */
      }
    }
    return this.estadoFecha(fecha);
  }

  pendientes(): Solicitud[] {
    return this.solicitudes.filter((s) => s.estado === "pendiente" && s.fecha >= fechaLocalISO());
  }

  /** Respuestas recientes (para el colaborador): aprobadas o rechazadas de fechas que no han pasado. */
  respuestas(): Solicitud[] {
    return this.solicitudes.filter((s) => s.estado !== "pendiente" && s.fecha >= fechaLocalISO());
  }

  // ---------------- Acciones del colaborador ----------------

  async pedirAutorizacion(fecha: string, motivo: string): Promise<void> {
    const c = almacen.cuenta;
    if (!c || !this.cliente) throw new Error("Necesitas internet para pedir autorización.");
    const id = nuevoId("sol");
    const s = { nombre: c.nombre, fecha, motivo: motivo.trim().slice(0, 200), estado: "pendiente" as const, creada: Date.now() };
    await this.cliente.poner(`${R_SOLICITUDES}/${c.uid}/${id}`, s);
    this.vistas.add(`${c.uid}/${id}/pendiente`);
    this.solicitudes = [{ id, uid: c.uid, ...s }, ...this.solicitudes];
  }

  async cancelarSolicitud(s: Solicitud): Promise<void> {
    if (!this.cliente) throw new Error("Necesitas internet.");
    await this.cliente.borrar(`${R_SOLICITUDES}/${s.uid}/${s.id}`);
    this.solicitudes = this.solicitudes.filter((x) => !(x.uid === s.uid && x.id === s.id));
  }

  // ---------------- Acciones del administrador ----------------

  async responder(s: Solicitud, estado: "aprobada" | "rechazada", respuesta = ""): Promise<void> {
    if (!this.cliente) throw new Error("Necesitas internet para responder.");
    const nueva = { nombre: s.nombre, fecha: s.fecha, motivo: s.motivo, estado, creada: s.creada, respondida: Date.now(), ...(respuesta.trim() ? { respuesta: respuesta.trim().slice(0, 200) } : {}) };
    await this.cliente.poner(`${R_SOLICITUDES}/${s.uid}/${s.id}`, nueva);
    this.vistas.add(`${s.uid}/${s.id}/${estado}`);
    this.solicitudes = this.solicitudes.map((x) => (x.uid === s.uid && x.id === s.id ? { ...x, ...nueva } : x));
  }

  async crearColaborador(d: { nombre: string; correo: string; contrasena: string; telefono?: string }): Promise<string> {
    const sesion = sesionGuardada();
    if (!sesion || !this.cliente || !this.esAdmin) throw new Error("Entra como administrador y con internet para crear cuentas.");
    const nueva = await crearCuenta(d.correo.trim(), d.contrasena, sesion.apiKey);
    const uid = nueva.uid || "";
    const m: Miembro = { nombre: d.nombre.trim(), correo: d.correo.trim(), activo: true, creado: Date.now(), ...(d.telefono?.trim() ? { telefono: d.telefono.trim() } : {}) };
    await this.cliente.poner(`${R_MIEMBROS}/${uid}`, m);
    this.miembros = { ...this.miembros, [uid]: m };
    return uid;
  }

  async activarMiembro(uid: string, activo: boolean): Promise<void> {
    if (!this.cliente) throw new Error("Necesitas internet.");
    await this.cliente.poner(`${R_MIEMBROS}/${uid}/activo`, activo);
    if (this.miembros[uid]) this.miembros = { ...this.miembros, [uid]: { ...this.miembros[uid], activo } };
  }
}

export const colaboracion = new Colaboracion();
