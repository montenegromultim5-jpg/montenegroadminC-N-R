// Agenda: eventos, sesiones (propias y de contratos) y rentas, por día.
import { estadoDeuda, equipoTexto } from "./contratos";
import { diasHasta } from "./fechas";
import type { Estado, Evento, Renta, Sesion } from "./tipos";

/** Sesiones guardadas + las que vienen dentro de un contrato (fechaSesion) sin sesión aparte. */
export function todasLasSesiones(estado: Pick<Estado, "sesiones" | "eventos">): Sesion[] {
  const propias = estado.sesiones.filter((s) => Boolean(s.fecha));
  const deContratos: Sesion[] = estado.eventos
    .filter((ev) => Boolean(ev.fechaSesion) && !propias.some((s) => s.contratoId === ev.id))
    .map((ev) => ({
      id: "evses_" + ev.id,
      esDeContrato: true,
      contratoId: ev.id,
      tipo: "Sesión de fotos (del contrato)",
      fecha: ev.fechaSesion as string,
      horaInicio: ev.horaSesion || "16:00",
      horaFin: "18:00",
      cliente: ev.cliente,
      telefono: ev.telefono || "",
      lugar: ev.lugarSesion || ev.lugar || "Por confirmar",
      notas: `Sesión del contrato ${ev.paqueteNombre || ""} (evento: ${ev.fecha})`,
    }));
  return [...propias, ...deContratos];
}

export type TipoCita = "evento" | "sesion" | "renta";

export interface Cita {
  tipo: TipoCita;
  id: string;
  fecha: string;
  hora: string;
  titulo: string;
  detalle: string;
  lugar: string;
  mapsUrl?: string;
  telefono?: string;
  saldo: number;
  evento?: Evento;
  sesion?: Sesion;
  renta?: Renta;
}

export function citasDe(estado: Estado): Cita[] {
  const citas: Cita[] = [];
  for (const ev of estado.eventos) {
    if (!ev.fecha) continue;
    citas.push({
      tipo: "evento",
      id: ev.id,
      fecha: ev.fecha,
      hora: ev.bloques?.[0]?.inicio || "",
      titulo: ev.cliente,
      detalle: ev.paqueteNombre || "Evento",
      lugar: [ev.dirRecepcion, ev.lugar].filter((s) => s && s !== "Por confirmar").join(", "),
      mapsUrl: ev.mapsUrl,
      telefono: ev.telefono,
      saldo: estadoDeuda(ev).deudaBase,
      evento: ev,
    });
  }
  for (const s of todasLasSesiones(estado)) {
    citas.push({
      tipo: "sesion",
      id: s.id,
      fecha: s.fecha,
      hora: s.horaInicio || "",
      titulo: s.cliente,
      detalle: s.tipo || "Sesión de fotos",
      lugar: s.lugar && s.lugar !== "Por confirmar" ? s.lugar : "",
      mapsUrl: s.mapsUrl,
      telefono: s.telefono,
      saldo: 0,
      sesion: s,
    });
  }
  for (const r of estado.rentas) {
    if (!r.fecha) continue;
    citas.push({
      tipo: "renta",
      id: r.id,
      fecha: r.fecha,
      hora: r.horaInicio || "",
      titulo: r.cliente,
      detalle: "Renta: " + equipoTexto(r.equipo, estado.inventario),
      lugar: "",
      telefono: r.telefono,
      saldo: 0,
      renta: r,
    });
  }
  return citas.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || "99").localeCompare(b.hora || "99"));
}

export function citasDelDia(estado: Estado, fecha: string): Cita[] {
  return citasDe(estado).filter((c) => c.fecha === fecha);
}

/** Lo que viene en los próximos N días (eventos no entregados, sesiones y rentas). */
export function proximas(estado: Estado, dias = 14, hoy = new Date()): Cita[] {
  return citasDe(estado).filter((c) => {
    const d = diasHasta(c.fecha, hoy);
    return d >= 0 && d <= dias;
  });
}

/** Avisos: eventos y sesiones en 7 días o menos, rentas en 3 días o menos. */
export function avisos(estado: Estado, hoy = new Date()): Cita[] {
  return citasDe(estado).filter((c) => {
    const d = diasHasta(c.fecha, hoy);
    if (d < 0) return false;
    if (c.tipo === "evento") return d <= 7 && c.evento?.estadoMaterial !== "entregado";
    if (c.tipo === "sesion") return d <= 7;
    return d <= 3;
  });
}

/** Días del mes "AAAA-MM" que tienen algo agendado, por tipo. */
export function marcasDelMes(estado: Estado, ym: string): Map<string, Set<TipoCita>> {
  const m = new Map<string, Set<TipoCita>>();
  for (const c of citasDe(estado)) {
    if (!c.fecha.startsWith(ym)) continue;
    if (!m.has(c.fecha)) m.set(c.fecha, new Set());
    m.get(c.fecha)!.add(c.tipo);
  }
  return m;
}
