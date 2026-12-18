// Avisos del sistema (notificaciones) para lo que ocurre hoy o mañana: uno por cita y por día.
import { almacen } from "../datos/almacen.svelte";
import { avisos } from "../dominio/agenda";
import { diasHasta, fechaLocalISO } from "../dominio/fechas";
import { avisoSistema, permisoAvisos } from "./puente";

const LLAVE = "montenegro_v2_avisos_enviados";

export async function revisarAvisosDelSistema(): Promise<void> {
  if ((await permisoAvisos()) !== "granted") return;
  const hoy = fechaLocalISO();
  let enviados: Record<string, string> = {};
  try {
    enviados = JSON.parse(localStorage.getItem(LLAVE) || "{}");
  } catch {
    enviados = {};
  }
  for (const c of avisos(almacen.estado)) {
    const d = diasHasta(c.fecha);
    if (d > 1) continue;
    const clave = `${c.tipo}:${c.id}`;
    if (enviados[clave] === hoy) continue;
    const cuando = d === 0 ? "hoy" : "mañana";
    const que = c.tipo === "evento" ? "Evento" : c.tipo === "sesion" ? "Sesión de fotos" : "Renta de equipo";
    avisoSistema(`${que} ${cuando}: ${c.titulo}`, [c.hora ? `${c.hora} hrs` : "", c.detalle, c.lugar].filter(Boolean).join(", "));
    enviados[clave] = hoy;
  }
  try {
    localStorage.setItem(LLAVE, JSON.stringify(enviados));
  } catch {
    /* sin almacenamiento */
  }
}
