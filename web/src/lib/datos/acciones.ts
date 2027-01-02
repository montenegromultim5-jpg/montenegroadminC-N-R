// Todo lo que modifica datos pasa por aquí: aplica las reglas, marca la hora de edición,
// guarda en el dispositivo y deja lista la subida a la nube.
import { agregarAbono, anticipoDe, aplicarEtapa, buscarDuplicado, eliminarAbono, fijarAnticipo, liquidar, ordenarEventos, pagosDe, recalcularTotales, textosHorario, ajustarSanciones } from "../dominio/contratos";
import { num } from "../dominio/dinero";
import { fechaLocalISO } from "../dominio/fechas";
import { aplicarTotales, formatearFolio, ordenarNotas, siguienteFolio, sincronizarNotaDeRenta } from "../dominio/notas";
import { nuevoId } from "../dominio/texto";
import type { EstadoMaterial, EstadoNota, Evento, Nota, PerfilRenta, Renta, Sesion } from "../dominio/tipos";
import { avisos } from "../ui/avisos.svelte";
import { almacen, tocar } from "./almacen.svelte";

const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const est = () => almacen.estado;

function guardar() {
  almacen.guardar();
}

/** Quita un elemento de una lista y ofrece deshacer. */
function borrarConDeshacer<T>(lista: T[], i: number, texto: string, alDeshacer?: () => void): void {
  if (i < 0) return;
  const [quitado] = lista.splice(i, 1);
  guardar();
  avisos.conDeshacer(texto, () => {
    lista.splice(Math.min(i, lista.length), 0, quitado);
    alDeshacer?.();
    guardar();
  });
}

// ---------------- Contratos ----------------

export function contrato(id: string): Evento | undefined {
  return est().eventos.find((e) => e.id === id);
}

/** Guarda un contrato nuevo o editado. Si ya existe uno del mismo cliente y fecha, lo actualiza (como antes). */
export function guardarContrato(borrador: Evento, opciones: { impreso?: boolean } = {}): Evento {
  const ev = copia(borrador);
  const paquete = est().paquetes.find((p) => p.id === ev.paqueteId);
  if (paquete) ev.paqueteNombre = paquete.nombre;
  if (!ev.paqueteNombre) ev.paqueteNombre = "Servicio Fotografía y Video";
  if (!ev.dirRecepcion) ev.dirRecepcion = "Por confirmar";
  const h = textosHorario(ev.modoHorario || "bloques", ev.bloques, ev.horasTotales);
  ev.horarioCeremonia = h.horarioCeremonia;
  ev.horarioRecepcion = h.horarioRecepcion;
  ev.bloquesTexto = h.bloquesTexto;
  ev.total = num(ev.total);
  if (opciones.impreso !== undefined) ev.impreso = opciones.impreso;
  recalcularTotales(ev);
  tocar(ev);

  const lista = est().eventos;
  let i = ev.id ? lista.findIndex((e) => e.id === ev.id) : -1;
  let porDuplicado = false;
  if (i < 0) {
    const dup = buscarDuplicado(lista, ev.cliente, ev.fecha);
    if (dup) {
      i = lista.indexOf(dup);
      porDuplicado = true;
    }
  }
  // Un contrato «nuevo» del mismo cliente y fecha actualiza al que ya existe (como antes), pero sin borrarle
  // los pagos que ya tenía; su anticipo solo se agrega si el otro no tenía.
  if (porDuplicado && pagosDe(lista[i]).length) {
    const nuevo = anticipoDe(ev).monto;
    ev.abonos = pagosDe(lista[i]).map((a) => ({ ...a }));
    if (nuevo > 0 && !anticipoDe(lista[i]).tiene) fijarAnticipo(ev, nuevo);
    recalcularTotales(ev);
  }
  if (i >= 0) {
    ev.id = lista[i].id;
    // El código del QR no cambia al editar (el cliente ya lo tiene impreso)
    if (!ev.codigoCliente && lista[i].codigoCliente) ev.codigoCliente = lista[i].codigoCliente;
    lista[i] = ev;
  } else {
    if (!ev.id) ev.id = nuevoId("ev");
    lista.push(ev);
  }
  ordenarEventos(lista);
  guardar();
  return contrato(ev.id) as Evento;
}

export function nuevoContratoVacio(fecha = fechaLocalISO()): Evento {
  const paquete = est().paquetes[1] || est().paquetes[0];
  return {
    id: "",
    cliente: "",
    telefono: "",
    telefono2: "",
    fechaCotizacion: fechaLocalISO(),
    fecha,
    fechaSesion: "",
    horaSesion: "16:00",
    lugarSesion: "",
    lugar: "",
    dirCeremonia: "",
    dirRecepcion: "",
    mapsUrl: "",
    paqueteId: paquete?.id || "",
    paqueteNombre: paquete?.nombre || "",
    horasTotales: paquete?.horas || 6,
    detalles: paquete?.descripcion || "",
    fotosSeleccionadas: "",
    modoHorario: "bloques",
    bloques: [
      { nombre: "Bloque 1 (Ceremonia / Misa)", inicio: "13:00", fin: "14:00" },
      { nombre: "Bloque 2 (Recepción / Salón)", inicio: "17:00", fin: "23:00" },
    ],
    total: paquete?.precio || 0,
    inversionPaquete: paquete ? num(paquete.inversion ?? est().config.inversionBasePaquete) : num(est().config.inversionBasePaquete),
    anticipo: 0,
    totalAbonado: 0,
    abonos: [],
    saldo: paquete?.precio || 0,
    estadoMaterial: "pendiente",
    prioridad: "normal",
    impreso: false,
    equipo: {},
  };
}

/** Contrato hecho antes en papel o evento rápido: queda en la agenda sin imprimir uno nuevo. */
export function registrarContratoAnterior(d: { cliente: string; fecha: string; lugar: string; telefono?: string; mapsUrl?: string; paquete?: string; detalles?: string; total?: number; inversion?: number; anticipo?: number }): Evento {
  const total = num(d.total);
  const anticipo = num(d.anticipo);
  const ev: Evento = {
    id: nuevoId("ev"),
    esEventoSinContrato: true,
    cliente: d.cliente.trim(),
    telefono: (d.telefono || "").trim(),
    telefono2: "",
    fechaCotizacion: d.fecha,
    fecha: d.fecha,
    fechaSesion: "",
    horaSesion: "16:00",
    lugarSesion: "",
    lugar: d.lugar.trim(),
    dirCeremonia: "",
    dirRecepcion: d.lugar.trim(),
    mapsUrl: (d.mapsUrl || "").trim(),
    paqueteId: "",
    paqueteNombre: (d.paquete || "").trim() || "Contrato Anterior / Evento Agendado",
    horasTotales: 6,
    detalles: (d.detalles || "").trim() || "1. [FOTO] Contrato realizado previamente",
    modoHorario: "bloques",
    bloques: [],
    horarioCeremonia: "",
    horarioRecepcion: "",
    bloquesTexto: (d.detalles || "").trim() || "Horario en contrato físico anterior",
    total,
    inversionPaquete: num(d.inversion),
    anticipo,
    totalAbonado: anticipo,
    abonos: anticipo > 0 ? [{ id: nuevoId("ab_ant"), fecha: d.fecha, monto: anticipo, nota: "Anticipo / Pagos previos" }] : [],
    saldo: Math.max(0, total - anticipo),
    estadoMaterial: "pendiente",
    prioridad: "normal",
    impreso: true,
    equipo: {},
  };
  tocar(ev);
  est().eventos.push(ev);
  ordenarEventos(est().eventos);
  guardar();
  return ev;
}

export function editarContrato(id: string, cambios: Partial<Evento>): void {
  const ev = contrato(id);
  if (!ev) return;
  Object.assign(ev, cambios);
  recalcularTotales(ev);
  tocar(ev);
  guardar();
}

export function eliminarContrato(id: string): void {
  const lista = est().eventos;
  const ev = contrato(id);
  borrarConDeshacer(lista, lista.findIndex((e) => e.id === id), `Contrato de ${ev?.cliente || "cliente"} borrado.`);
}

export function registrarPago(id: string, pago: { monto: number; fecha?: string; nota?: string }): void {
  const ev = contrato(id);
  if (!ev || num(pago.monto) <= 0) return;
  agregarAbono(ev, pago);
  tocar(ev);
  guardar();
}

export function liquidarContrato(id: string): void {
  const ev = contrato(id);
  if (!ev) return;
  liquidar(ev);
  tocar(ev);
  guardar();
}

export function borrarPago(id: string, indice: number): void {
  const ev = contrato(id);
  if (!ev) return;
  const antes = copia(ev.abonos || []);
  const anticipoAntes = ev.anticipo;
  eliminarAbono(ev, indice);
  tocar(ev);
  guardar();
  avisos.conDeshacer("Pago borrado.", () => {
    const e = contrato(id);
    if (!e) return;
    e.abonos = antes;
    e.anticipo = anticipoAntes;
    recalcularTotales(e);
    tocar(e);
    guardar();
  });
}

export function cambiarEtapa(id: string, etapa: EstadoMaterial): void {
  const ev = contrato(id);
  if (!ev) return;
  aplicarEtapa(ev, etapa);
  tocar(ev);
  guardar();
}

export function alternarPrioridad(id: string): void {
  const ev = contrato(id);
  if (!ev) return;
  ev.prioridad = ev.prioridad === "alta" ? "normal" : "alta";
  tocar(ev);
  guardar();
}

export function marcarImpreso(id: string, impreso: boolean): void {
  const ev = contrato(id);
  if (!ev) return;
  ev.impreso = impreso;
  tocar(ev);
  guardar();
}

/** Corrige el día desde el que corren los recargos (el día en que quedó listo el material). */
export function cambiarFechaListo(id: string, fecha: string): void {
  const ev = contrato(id);
  if (!ev || !fecha) return;
  ev.fechaListo = fecha;
  tocar(ev);
  guardar();
}

/** Deja de usar el número de recargos fijado a mano: se vuelven a contar solos desde que el material quedó listo. */
export function recargosAutomaticos(id: string): void {
  const ev = contrato(id);
  if (!ev) return;
  delete ev.sancionesAplicadas;
  delete ev.marcadoNoPagado3M;
  tocar(ev);
  guardar();
}

export function cambiarRecargos(id: string, delta: number): void {
  const ev = contrato(id);
  if (!ev) return;
  ajustarSanciones(ev, delta);
  tocar(ev);
  guardar();
}

// ---------------- Sesiones ----------------

export function guardarSesion(s: Sesion): Sesion {
  const lista = est().sesiones;
  const ses = copia(s);
  if (!ses.id || ses.id.startsWith("evses_")) ses.id = nuevoId("ses");
  tocar(ses);
  let i = lista.findIndex((x) => x.id === s.id);
  if (i < 0 && ses.contratoId) i = lista.findIndex((x) => x.contratoId === ses.contratoId);
  if (i >= 0) {
    ses.id = lista[i].id;
    lista[i] = ses;
  } else lista.push(ses);
  if (ses.contratoId) {
    const ev = contrato(ses.contratoId);
    if (ev) {
      ev.fechaSesion = ses.fecha;
      ev.horaSesion = ses.horaInicio;
      ev.lugarSesion = ses.lugar;
      tocar(ev);
    }
  }
  lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
  guardar();
  return ses;
}

export function eliminarSesion(s: Sesion): void {
  if (s.id.startsWith("evses_") && s.contratoId) {
    const ev = contrato(s.contratoId);
    if (!ev) return;
    const antes = { fechaSesion: ev.fechaSesion, horaSesion: ev.horaSesion, lugarSesion: ev.lugarSesion };
    ev.fechaSesion = "";
    tocar(ev);
    guardar();
    avisos.conDeshacer("Sesión quitada del contrato.", () => {
      Object.assign(ev, antes);
      tocar(ev);
      guardar();
    });
    return;
  }
  const lista = est().sesiones;
  borrarConDeshacer(lista, lista.findIndex((x) => x.id === s.id), `Sesión de ${s.cliente} borrada.`);
}

// ---------------- Rentas ----------------

export function guardarRenta(r: Renta): Renta {
  const ren = copia(r);
  if (!ren.id) ren.id = nuevoId("ren");
  ren.total = num(ren.total);
  tocar(ren);
  const lista = est().rentas;
  const i = lista.findIndex((x) => x.id === ren.id);
  if (i >= 0) lista[i] = ren;
  else lista.push(ren);
  const nota = est().notasGuardadas.find((n) => n.rentaId === ren.id);
  if (nota) {
    sincronizarNotaDeRenta(nota, ren, est().inventario);
    tocar(nota);
  }
  lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
  guardar();
  return ren;
}

export function eliminarRenta(id: string): void {
  const lista = est().rentas;
  const r = lista.find((x) => x.id === id);
  borrarConDeshacer(lista, lista.findIndex((x) => x.id === id), `Renta de ${r?.cliente || "cliente"} borrada.`);
}

export function guardarPerfil(r: Renta | PerfilRenta): PerfilRenta {
  const lista = est().perfilesClientesRenta;
  const i = lista.findIndex((p) => p.cliente.trim().toLowerCase() === r.cliente.trim().toLowerCase());
  const perfil: PerfilRenta = {
    id: i >= 0 ? lista[i].id : nuevoId("pf"),
    cliente: r.cliente.trim(),
    telefono: r.telefono || "",
    horaInicio: r.horaInicio || "09:00",
    horaFin: r.horaFin || "21:00",
    total: num(r.total),
    extras: r.extras || "",
    notas: r.notas || "",
    equipo: copia(r.equipo || {}),
    preciosEquipo: copia(r.preciosEquipo || {}),
  };
  if (i >= 0) lista[i] = perfil;
  else lista.push(perfil);
  guardar();
  return perfil;
}

export function eliminarPerfil(id: string): void {
  const lista = est().perfilesClientesRenta;
  const p = lista.find((x) => x.id === id);
  borrarConDeshacer(lista, lista.findIndex((x) => x.id === id), `Cliente frecuente ${p?.cliente || ""} borrado.`);
}

// ---------------- Notas ----------------

export function nota(id: string): Nota | undefined {
  return est().notasGuardadas.find((n) => n.id === id);
}

export function folioSugerido(): string {
  return formatearFolio(siguienteFolio(est().config, est().notasGuardadas));
}

/** Guarda la nota. Si es nueva, el contador de folio avanza al siguiente. */
export function guardarNota(borrador: Nota): Nota {
  const n = copia(borrador);
  n.cliente = n.cliente?.trim() || "Cliente Mostrador";
  const folioNum = parseInt(String(n.folio).replace(/[^0-9]/g, ""), 10);
  n.folio = !Number.isNaN(folioNum) && folioNum >= 1 ? formatearFolio(folioNum) : n.folio || formatearFolio(1);
  aplicarTotales(n);
  tocar(n);
  const lista = est().notasGuardadas;
  let i = n.id ? lista.findIndex((x) => x.id === n.id) : -1;
  if (i < 0 && n.rentaId) i = lista.findIndex((x) => x.rentaId === n.rentaId);
  if (i >= 0) {
    n.id = lista[i].id;
    if (lista[i].fechaEntregado && !n.fechaEntregado) n.fechaEntregado = lista[i].fechaEntregado;
    if (lista[i].codigoCliente && !n.codigoCliente) n.codigoCliente = lista[i].codigoCliente;
    lista[i] = n;
  } else {
    n.id = n.id || nuevoId("nota");
    lista.push(n);
    est().config.siguienteFolio = (!Number.isNaN(folioNum) && folioNum >= 1 ? folioNum : siguienteFolio(est().config, lista)) + 1;
  }
  ordenarNotas(lista);
  guardar();
  return nota(n.id) as Nota;
}

export function cambiarEstadoNota(id: string, estado: EstadoNota): void {
  const n = nota(id);
  if (!n) return;
  n.estado = estado;
  if (estado === "entregado") n.fechaEntregado = fechaLocalISO();
  tocar(n);
  guardar();
}

export function liquidarNota(id: string): void {
  const n = nota(id);
  if (!n) return;
  n.anticipo = num(n.total);
  aplicarTotales(n);
  tocar(n);
  guardar();
}

export function abonarNota(id: string, monto: number): void {
  const n = nota(id);
  if (!n || num(monto) <= 0) return;
  n.anticipo = Math.min(num(n.total), num(n.anticipo) + num(monto));
  aplicarTotales(n);
  tocar(n);
  guardar();
}

export function eliminarNota(id: string): void {
  const lista = est().notasGuardadas;
  const n = nota(id);
  borrarConDeshacer(lista, lista.findIndex((x) => x.id === id), `Nota ${n?.folio || ""} borrada.`);
}

export function reiniciarFolio(borrarNotas: boolean): void {
  if (borrarNotas) est().notasGuardadas.splice(0);
  est().config.siguienteFolio = 1;
  guardar();
}
