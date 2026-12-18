// Enlaces a otras apps: WhatsApp, Google Maps y Google Calendar (mismos textos que la versión anterior).
import { equipoTexto, estadoDeuda, pagosDe, textosHorario } from "./contratos";
import { dinero, num } from "./dinero";
import { fechaDMY, fechaLocalISO } from "./fechas";
import { enlaceWhatsApp } from "./texto";
import type { Config, Equipo, Evento, ItemCalculadora, Renta, Sesion } from "./tipos";

export function urlMaps(rawUrl?: string, ...direcciones: (string | undefined)[]): string {
  const u = (rawUrl || "").trim();
  if (u) return /^https?:\/\//i.test(u) ? u : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(u);
  const combinada = direcciones.map((s) => (s || "").trim()).filter((s) => s && s !== "Por confirmar").join(", ");
  return combinada ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(combinada) : "";
}

export function urlGoogleCalendar(o: { titulo: string; fecha: string; horaInicio?: string; horaFin?: string; lugar?: string; detalle?: string }): string {
  const f = (o.fecha || fechaLocalISO()).replaceAll("-", "");
  const hi = (o.horaInicio || "12:00").replace(":", "") + "00";
  const hf = (o.horaFin || "20:00").replace(":", "") + "00";
  const p = new URLSearchParams({ action: "TEMPLATE", text: o.titulo, dates: `${f}T${hi}/${f}T${hf}`, location: o.lugar || "", details: o.detalle || "" });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export function calendarDeEvento(ev: Evento, inventario: Equipo[]): string {
  const bloques = ev.bloques || [];
  const { bloquesTexto } = textosHorario(ev.modoHorario || "bloques", bloques, ev.horasTotales);
  const servicio = ev.paqueteNombre || "Fotografía y Video";
  const detalle = [
    `Cliente: ${ev.cliente} (Tel: ${ev.telefono || ""})`,
    `Paquete: ${servicio}`,
    `Incluye: ${ev.detalles || ""}`,
    `Ceremonia: ${ev.dirCeremonia || ""}`,
    `Recepción: ${ev.dirRecepcion || ""}`,
    "Bloques de horario:",
    bloquesTexto,
    `Equipo apartado: ${equipoTexto(ev.equipo, inventario)}`,
    `Saldo contra entrega: ${dinero(estadoDeuda(ev).deudaBase)} MXN`,
  ].join("\n");
  return urlGoogleCalendar({
    titulo: `${servicio} - ${ev.cliente}`,
    fecha: ev.fecha,
    horaInicio: bloques[0]?.inicio || "13:00",
    horaFin: bloques[bloques.length - 1]?.fin || "22:00",
    lugar: [ev.dirRecepcion, ev.lugar, "Edo. Méx."].filter(Boolean).join(", "),
    detalle,
  });
}

export function calendarDeSesion(s: Sesion): string {
  return urlGoogleCalendar({
    titulo: `${s.tipo || "Sesión de fotos"} - ${s.cliente}`,
    fecha: s.fecha,
    horaInicio: s.horaInicio || "16:00",
    horaFin: s.horaFin || "18:00",
    lugar: s.lugar,
    detalle: [s.telefono ? `Tel: ${s.telefono}` : "", s.notas || ""].filter(Boolean).join("\n"),
  });
}

export function calendarDeRenta(r: Renta, inventario: Equipo[]): string {
  return urlGoogleCalendar({
    titulo: `Renta de equipo - ${r.cliente}`,
    fecha: r.fecha,
    horaInicio: r.horaInicio || "09:00",
    horaFin: r.horaFin || "21:00",
    detalle: [`Equipo: ${equipoTexto(r.equipo, inventario)}`, r.extras ? `Extras: ${r.extras}` : "", `Total: ${dinero(r.total)} MXN`, r.notas || ""].filter(Boolean).join("\n"),
  });
}

/** Comprobante de un abono del contrato, con el historial de pagos. */
export function whatsappReciboAbono(ev: Evento, config: Config, indice = -1): string {
  const pagos = pagosDe(ev);
  const i = indice >= 0 && indice < pagos.length ? indice : pagos.length - 1;
  const pago = pagos[i];
  const d = estadoDeuda(ev);
  const historial = pagos.map((p, k) => `  #${k + 1}: ${dinero(p.monto)} MXN (${fechaDMY(p.fecha || ev.fecha)})`).join("\n");
  const msg = [
    `*COMPROBANTE DE ABONO — ${(config.negocio || "Montenegro Multimedia").toUpperCase()}*`,
    `*Cliente:* ${ev.cliente}`,
    `*Servicio:* ${ev.paqueteNombre || "Fotografía y Video"}`,
    `*Fecha del evento:* ${fechaDMY(ev.fecha)}`,
    "",
    pago ? `*Pago recibido (#${i + 1}):* ${dinero(pago.monto)} MXN` : "",
    pago ? `*Fecha de pago:* ${fechaDMY(pago.fecha || ev.fecha)}` : "",
    "",
    "*Historial de pagos a cuenta:*",
    historial,
    "",
    `*Costo total del contrato:* ${dinero(ev.total)} MXN`,
    `*Total abonado a cuenta:* ${dinero(d.totalAbonado)} MXN`,
    `*SALDO RESTANTE POR LIQUIDAR:* *${dinero(d.deudaBase)} MXN*`,
    "",
    `¡Gracias por tu preferencia! — ${config.representante || "Gilberto Montenegro Ruiz"}`,
  ].join("\n");
  return enlaceWhatsApp(ev.telefono, msg);
}

/** Recordatorio del saldo de un contrato. */
export function whatsappCobroContrato(ev: Evento, config: Config): string {
  const d = estadoDeuda(ev);
  const recargo = d.recargo > 0 ? ` Incluye ${d.numSanciones} recargo(s) del 10% por atraso: total ${dinero(d.totalConRecargo)} MXN.` : "";
  const msg = `Hola ${ev.cliente}, te saluda ${config.negocio || "Montenegro Multimedia"}. Te escribimos para dar seguimiento a tu servicio (${ev.paqueteNombre || "Fotografía y Video"}, ${fechaDMY(ev.fecha)}). Tu saldo restante es de ${dinero(d.deudaBase)} MXN.${recargo} ¡Gracias!`;
  return enlaceWhatsApp(ev.telefono, msg);
}

export function whatsappPedidoMaquila(proyecto: string, items: ItemCalculadora[], negocio: string): string {
  const lineas = items.map((it) => `• *${num(it.cant)}x* ${String(it.desc).replace(/\(Maquila\)|\(Costo proveedor\)/gi, "").trim()}`);
  const msg = `*PEDIDO DE MAQUILA / IMPRESIÓN — ${(negocio || "Montenegro Multimedia").toUpperCase()}*\nProyecto: ${proyecto || "Pedido"}\n\n${lineas.join("\n")}\n\nPor favor confirmar de recibido. ¡Gracias!`;
  return enlaceWhatsApp("", msg);
}
