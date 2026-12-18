// Arma el texto de los contratos a partir de las plantillas (mismas etiquetas que la versión anterior).
// En lugar de producir HTML, devuelve "segmentos": texto normal y los bloques especiales
// (lo que incluye el paquete y las firmas), que la vista de impresión dibuja de forma segura.
import { equipoTexto, pagosDe, saldoBase, textosHorario, totalAbonado } from "./contratos";
import { miles, num } from "./dinero";
import { convertirTextoGoogleDocEnPlantillaDinamica } from "./plantilla-google-docs";
import { extraerPuntosDeTexto, textoDesdePuntos } from "./puntos";
import type { Config, Equipo, Evento, Paquete } from "./tipos";

export type Segmento =
  | { tipo: "texto"; texto: string }
  | { tipo: "incluye" }
  | { tipo: "firmas" };

export interface ContextoContrato {
  config: Config;
  paquetes: Paquete[];
  inventario: Equipo[];
}

export function nombrePaquete(ev: Evento, paquetes: Paquete[]): string {
  const p = paquetes.find((x) => x.id === ev.paqueteId);
  return p?.nombre || ev.paqueteNombre || "Servicio de Fotografía y Video";
}

/** Valores de cada etiqueta [clave] para un contrato. */
export function variablesContrato(ev: Evento, ctx: ContextoContrato): Record<string, string> {
  const r = (v: unknown, hueco: string) => (v !== undefined && v !== null && String(v).trim() !== "" ? String(v) : hueco);
  const pagos = pagosDe(ev);
  const primer = pagos[0] ? num(pagos[0].monto) : 0;
  const abonado = totalAbonado(ev);
  const horario = textosHorario(ev.modoHorario || "bloques", ev.bloques, ev.horasTotales);
  const paquete = nombrePaquete(ev, ctx.paquetes);
  const dirRecepcion = r(ev.dirRecepcion, "________________________________");
  const lugar = r(ev.lugar, "________________");
  const puntos = extraerPuntosDeTexto(ev.detalles || "");
  return {
    cliente: r(ev.cliente, "___________________________"),
    telefono: r(ev.telefono, "________________"),
    telefono2: r(ev.telefono2, "________________"),
    fecha_evento: r(ev.fecha, "____-__-__"),
    fecha: r(ev.fecha, "____-__-__"),
    fecha_cotizacion: r(ev.fechaCotizacion, "____-__-__"),
    lugar,
    locacion: `${dirRecepcion}, ${lugar}`,
    direccion_ceremonia: r(ev.dirCeremonia, "________________________________"),
    direccion_recepcion: dirRecepcion,
    horario_ceremonia: horario.horarioCeremonia,
    horario_recepcion: horario.horarioRecepcion,
    bloques_horario: horario.bloquesTexto,
    horas_totales: r(ev.horasTotales, "__"),
    paquete,
    servicio: paquete,
    equipo: equipoTexto(ev.equipo, ctx.inventario),
    total: miles(ev.total),
    anticipo:
      pagos.length > 1
        ? `${miles(primer)} MXN inicial + ${pagos.length - 1} abono(s) posterior(es) — Total abonado: $${miles(abonado)}`
        : miles(primer),
    saldo: miles(saldoBase(ev)),
    negocio: ctx.config.negocio,
    representante: ctx.config.representante,
    domicilio: ctx.config.domicilio,
    // En texto plano (por ejemplo, para copiar a otro documento)
    descripcion_servicio_texto: puntos.length ? textoDesdePuntos(puntos) : "1. ___________________________",
  };
}

const BLOQUES: Record<string, "incluye" | "firmas"> = {
  descripcion_servicio: "incluye",
  detalles: "incluye",
  firmas_contrato_1: "firmas",
};

/** Reemplaza las etiquetas de la plantilla y separa los bloques especiales. */
export function segmentosContrato(plantillaCruda: string, numContrato: 1 | 2, ev: Evento, ctx: ContextoContrato): Segmento[] {
  const plantilla = convertirTextoGoogleDocEnPlantillaDinamica(plantillaCruda, numContrato).replace(/"\s*\[descripcion_servicio\]\s*"/g, "[descripcion_servicio]");
  const vars = variablesContrato(ev, ctx);
  const segmentos: Segmento[] = [];
  // Divide por los bloques especiales: [clave] o {clave}
  const partes = plantilla.split(/(\[(?:descripcion_servicio|detalles|firmas_contrato_1)\]|\{(?:descripcion_servicio|detalles|firmas_contrato_1)\})/g);
  for (const parte of partes) {
    const m = /^[\[{](descripcion_servicio|detalles|firmas_contrato_1)[\]}]$/.exec(parte);
    if (m) {
      segmentos.push({ tipo: BLOQUES[m[1]] });
      continue;
    }
    let texto = parte;
    for (const [k, v] of Object.entries(vars)) texto = texto.split(`[${k}]`).join(v).split(`{${k}}`).join(v);
    segmentos.push({ tipo: "texto", texto });
  }
  // Igual que antes: sin renglones vacíos de más alrededor de los bloques
  for (let i = 0; i < segmentos.length; i++) {
    const s = segmentos[i];
    if (s.tipo !== "texto") continue;
    if (segmentos[i + 1] && segmentos[i + 1].tipo !== "texto") s.texto = s.texto.replace(/\n{2,}\s*$/, "\n");
    if (segmentos[i - 1] && segmentos[i - 1].tipo !== "texto") s.texto = s.texto.replace(/^\s*\n{2,}/, "\n");
  }
  return segmentos.filter((s) => s.tipo !== "texto" || s.texto.length > 0);
}

/** El contrato como texto plano (para copiar o mandar). */
export function textoPlanoContrato(plantilla: string, numContrato: 1 | 2, ev: Evento, ctx: ContextoContrato): string {
  const vars = variablesContrato(ev, ctx);
  return segmentosContrato(plantilla, numContrato, ev, ctx)
    .map((s) =>
      s.tipo === "texto"
        ? s.texto
        : s.tipo === "incluye"
          ? vars.descripcion_servicio_texto
          : `\n__________________________          __________________________\n   ${ctx.config.negocio}                  ${vars.cliente}\n   ${ctx.config.representante}                  EL CLIENTE`,
    )
    .join("");
}

/** Qué tan llena va la hoja 1 (para elegir una letra más compacta y que quepa en una hoja). */
export function densidadHoja1(ev: Evento): 0 | 1 | 2 | 3 {
  const pts = extraerPuntosDeTexto(ev.detalles || "");
  const foto = pts.filter((p) => p.cat === "FOTO").length;
  const video = pts.filter((p) => p.cat === "VIDEO").length;
  const extra = Math.max(0, (ev.bloques?.length ?? 2) - 2);
  const carga = Math.max(foto, video) + extra;
  if (carga >= 9) return 3;
  if (carga >= 6) return 2;
  if (carga >= 4) return 1;
  return 0;
}

export { convertirTextoGoogleDocEnPlantillaDinamica };
