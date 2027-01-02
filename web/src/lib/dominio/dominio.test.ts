import { describe, expect, it } from "vitest";
import { NOTA_ANTICIPO, agregarAbono, anticipoDe, aplicarEtapa, fijarAnticipo, disponibilidad, estadoDeuda, faltantesDeEquipo, inversionEfectiva, liquidar, retraso, saldoBase, textosHorario } from "./contratos";
import { balance } from "./finanzas";
import { abonarDeuda, cobrosPendientes, cobrosPorGrupo, deudasPorPersona, fraseDeuda, nuevaDeuda, restaDeudor } from "./cobros";
import { diasHasta, fechaLocalISO } from "./fechas";
import { normalizarEstado } from "./normalizar";
import { formatearFolio, itemsDesdeRenta, mayoreo4x6, siguienteFolio, totalesNota } from "./notas";
import { segmentosContrato, variablesContrato } from "./plantillas";
import { estadoInicial } from "./predeterminados";
import { extraerPuntosDeTexto } from "./puntos";
import { insumosDesdeTexto } from "./maquila";
import type { Evento } from "./tipos";

const HOY = new Date(2026, 11, 8, 20, 30); // 8 dic 2026, 8:30 p. m.

function contrato(extra: Partial<Evento> = {}): Evento {
  return { id: "ev_1", cliente: "Ana López", telefono: "7131234567", fecha: "2026-12-20", total: 10000, ...extra } as Evento;
}

describe("fechas en hora local", () => {
  it("después de las 6 p. m. sigue siendo el mismo día", () => {
    expect(fechaLocalISO(HOY)).toBe("2026-12-08");
  });
  it("cuenta días hasta una fecha", () => {
    expect(diasHasta("2026-12-20", HOY)).toBe(12);
    expect(diasHasta("2026-12-01", HOY)).toBe(-7);
  });
});

describe("pagos y saldo del contrato", () => {
  it("un anticipo viejo cuenta como primer pago", () => {
    expect(saldoBase(contrato({ anticipo: 3000 }))).toBe(7000);
  });
  it("agregar un abono conserva el anticipo y actualiza los campos que lee la versión anterior", () => {
    const ev = contrato({ anticipo: 3000 });
    agregarAbono(ev, { monto: 2000, fecha: "2026-12-05" });
    expect(ev.abonos!.map((a) => a.monto)).toEqual([3000, 2000]);
    expect(ev.abonos![0].nota).toBe("1er Anticipo");
    expect(ev.abonos![1].nota).toBe("Abono #2");
    expect([ev.totalAbonado, ev.anticipo, ev.saldo]).toEqual([5000, 3000, 5000]);
  });
  it("liquidar agrega la liquidación final", () => {
    const ev = contrato({ abonos: [{ fecha: "2026-12-01", monto: 4000 }] });
    expect(liquidar(ev, "2026-12-08")).toBe(6000);
    expect(ev.saldo).toBe(0);
    expect(ev.abonos!.at(-1)!.nota).toBe("Liquidación final");
  });
});

describe("recargos del 10% por atraso", () => {
  it("cuenta un recargo por cada 30 días desde que el material quedó listo", () => {
    const d = estadoDeuda(contrato({ fecha: "2026-08-01", estadoMaterial: "listo", fechaListo: "2026-09-30", abonos: [{ fecha: "2026-07-01", monto: 5000 }] }), HOY);
    expect(d.diasPasados).toBe(129);
    expect(d.diasDesdeListo).toBe(69);
    expect(d.inicioRecargos).toBe("2026-09-30");
    expect(d.numSanciones).toBe(2);
    expect(d.montoPorSancion).toBe(500);
    expect(d.totalConRecargo).toBe(6000);
    expect(d.moroso3Meses).toBe(false);
  });
  it("mientras el material no está listo no corren recargos, aunque el evento ya pasó", () => {
    for (const estadoMaterial of ["pendiente", "proceso", "seleccion"] as const) {
      const d = estadoDeuda(contrato({ fecha: "2026-06-01", estadoMaterial, abonos: [{ fecha: "2026-05-01", monto: 5000 }] }), HOY);
      expect(d.numSanciones).toBe(0);
      expect(d.inicioRecargos).toBe("");
      expect(d.deudaBase).toBe(5000);
    }
  });
  it("al marcar listo guarda el día; regresar a una etapa anterior lo borra; entregar lo conserva", () => {
    const ev = contrato({ fecha: "2026-06-01", estadoMaterial: "proceso" });
    aplicarEtapa(ev, "listo", "2026-12-01");
    expect(ev.fechaListo).toBe("2026-12-01");
    aplicarEtapa(ev, "listo", "2026-12-05");
    expect(ev.fechaListo).toBe("2026-12-01");
    aplicarEtapa(ev, "entregado", "2026-12-07");
    expect([ev.fechaListo, ev.fechaEntregado]).toEqual(["2026-12-01", "2026-12-07"]);
    aplicarEtapa(ev, "proceso", "2026-12-08");
    expect(ev.fechaListo).toBeUndefined();
  });
  it("un contrato que ya estaba listo sin día guardado cuenta desde el evento, como antes", () => {
    expect(estadoDeuda(contrato({ fecha: "2026-09-30", estadoMaterial: "listo", abonos: [{ fecha: "2026-09-01", monto: 5000 }] }), HOY).numSanciones).toBe(2);
  });
  it("los recargos fijados a mano se respetan", () => {
    const d = estadoDeuda(contrato({ fecha: "2026-06-01", estadoMaterial: "proceso", sancionesAplicadas: 1 }), HOY);
    expect([d.numSanciones, d.recargosManuales]).toEqual([1, true]);
  });
  it("sin recargos si ya se entregó o está pagado", () => {
    expect(estadoDeuda(contrato({ fecha: "2026-01-01", estadoMaterial: "entregado" }), HOY).numSanciones).toBe(0);
    expect(estadoDeuda(contrato({ fecha: "2026-01-01", abonos: [{ fecha: "x", monto: 10000 }] }), HOY).deudaBase).toBe(0);
  });
  it("marca atraso cuando el material no avanza después de los días de alerta", () => {
    const cfg = estadoInicial().config;
    expect(retraso(contrato({ fecha: "2026-11-20", total: 0 }), cfg, HOY).atrasado).toBe(true);
    expect(retraso(contrato({ fecha: "2026-12-01", total: 0 }), cfg, HOY).atrasado).toBe(false);
  });
});

describe("inversión y disponibilidad", () => {
  it("usa la inversión del paquete o la base", () => {
    const e = estadoInicial();
    expect(inversionEfectiva(contrato({ paqueteId: "pkg_1" }), e.paquetes, e.config)).toBe(1000);
    expect(inversionEfectiva(contrato({ inversionPaquete: 2500 }), e.paquetes, e.config)).toBe(2500);
    expect(inversionEfectiva(contrato({ inversionManualCero: true }), e.paquetes, e.config)).toBe(0);
  });
  it("descuenta el equipo de contratos y rentas del mismo día", () => {
    const e = estadoInicial();
    e.eventos = [contrato({ equipo: { eq1: 1, eq3: 1 } })];
    e.rentas = [{ id: "r1", cliente: "X", fecha: "2026-12-20", total: 500, equipo: { eq1: 1 } }];
    const d = disponibilidad(e, "2026-12-20");
    expect(d.eq1.disponible).toBe(0);
    expect(d.eq3.disponible).toBe(0);
    expect(d.eq2.disponible).toBe(2);
    expect(faltantesDeEquipo({ eq1: 1 }, d)).toHaveLength(1);
    expect(disponibilidad(e, "2026-12-20", "ev_1").eq1.disponible).toBe(1);
  });
});

describe("contrato impreso", () => {
  it("reemplaza las etiquetas y separa la caja de lo que incluye y las firmas", () => {
    const e = estadoInicial();
    const ev = contrato({ lugar: "Tenancingo", detalles: "1. [FOTO] 100 fotos 4x6\n2. [VIDEO] Video editado", abonos: [{ fecha: "2026-12-01", monto: 3000 }] });
    const seg = segmentosContrato(e.config.plantilla1, 1, ev, e);
    const texto = seg.filter((s) => s.tipo === "texto").map((s) => (s as { texto: string }).texto).join("");
    expect(texto).toContain("( Ana López )");
    expect(texto).toContain("( 2026-12-20 )");
    expect(texto).toContain("10,000");
    expect(texto).not.toMatch(/\[(cliente|fecha_evento|total)\]/);
    expect(seg.some((s) => s.tipo === "incluye")).toBe(true);
    expect(seg.some((s) => s.tipo === "firmas")).toBe(true);
  });
  it("el anticipo describe varios abonos igual que antes", () => {
    const e = estadoInicial();
    const v = variablesContrato(contrato({ abonos: [{ fecha: "a", monto: 3000 }, { fecha: "b", monto: 1000 }] }), e);
    expect(v.anticipo).toBe("3,000 MXN inicial + 1 abono(s) posterior(es) — Total abonado: $4,000");
    expect(v.saldo).toBe("6,000");
  });
  it("arma el texto de horario por bloques", () => {
    const t = textosHorario("bloques", [{ nombre: "Misa", inicio: "13:00", fin: "14:00" }, { nombre: "Salón", inicio: "17:00", fin: "23:00" }], 7);
    expect(t.bloquesTexto).toBe("• Misa: de 13:00 a 14:00 hrs (1 hrs)   |   • Salón: de 17:00 a 23:00 hrs (6 hrs)");
  });
  it("separa los puntos de foto y video", () => {
    expect(extraerPuntosDeTexto("1. [FOTO] Fotos\n2. [VIDEO] Dron\n3. Sin etiqueta").map((p) => p.cat)).toEqual(["FOTO", "VIDEO"]);
    expect(extraerPuntosDeTexto("Cobertura, video editado, USB").map((p) => p.cat)).toEqual(["FOTO", "VIDEO", "VIDEO"]);
  });
});

describe("notas 10x15", () => {
  it("folio siguiente y formato de 3 dígitos", () => {
    const e = estadoInicial();
    expect(siguienteFolio(e.config, [{ folio: "007" }, { folio: "012" }] as never)).toBe(13);
    e.config.siguienteFolio = 4;
    expect(siguienteFolio(e.config, [])).toBe(4);
    expect(formatearFolio(9)).toBe("009");
  });
  it("totales con descuento y anticipo", () => {
    expect(totalesNota([{ cant: 50, desc: "4x6", precio: 10 }, { cant: 1, desc: "USB", precio: 250 }], 100, 300)).toEqual({ subtotal: 750, descuento: 100, total: 650, anticipo: 300, saldo: 350 });
  });
  it("mayoreo 4x6 como descuento o precio directo", () => {
    const items = [{ cant: 100, desc: "Fotografía tamaño postal (4x6)", precio: 10 }];
    expect(mayoreo4x6(items, "descuento")).toMatchObject({ descuento: 200, piezas: 100 });
    mayoreo4x6(items, "directo");
    expect(items[0].precio).toBe(8);
  });
  it("una renta se desglosa en renglones de la nota", () => {
    const inv = estadoInicial().inventario;
    const items = itemsDesdeRenta({ id: "r", cliente: "M", fecha: "2026-12-20", total: 1200, horaInicio: "09:00", horaFin: "21:00", equipo: { eq1: 2 }, extras: "Tripié, batería" }, inv);
    expect(items[0]).toMatchObject({ cant: 2, desc: "Renta: Cámara de Video (09:00 a 21:00 hrs)", precio: 600, origenRentaEqId: "eq1" });
    expect(items.slice(1).map((i) => i.desc)).toEqual(["Extra / Accesorio en renta: Tripié", "Extra / Accesorio en renta: batería"]);
  });
});

describe("cobros", () => {
  it("frase de la deuda como en Por cobrar", () => {
    expect(fraseDeuda("Renta de equipo", "2026-11-27", 1200, 1000)).toBe("Restan $200 de renta de equipo del 27/11/26. Dejó a cuenta $1,000 de $1,200.");
  });
  it("reúne contratos, notas y otras deudas en una sola lista", () => {
    const e = estadoInicial();
    e.eventos = [contrato({ abonos: [{ fecha: "2026-12-01", monto: 4000 }] })];
    e.notasGuardadas = [{ id: "n1", folio: "001", fecha: "2026-12-01", cliente: "Mostrador", items: [], subtotal: 500, total: 500, anticipo: 200, saldo: 300 }];
    nuevaDeuda(e.deudores, { nombre: "Manuel", concepto: "Renta de equipo", fecha: "2026-11-27", monto: 1200, anticipo: 1000 });
    const c = cobrosPendientes(e, HOY);
    expect(c.map((x) => [x.origen, x.resta])).toEqual([["contrato", 6000], ["nota", 300], ["deuda", 200]]);
    expect(restaDeudor(e.deudores[0])).toBe(200);
  });
  it("las deudas de persona llevan su propia cuenta, aparte de los eventos", () => {
    const e = estadoInicial();
    e.eventos = [contrato({ abonos: [{ fecha: "2026-12-01", monto: 4000 }] })];
    nuevaDeuda(e.deudores, { nombre: "Manuel", concepto: "Renta de equipo", fecha: "2026-11-27", monto: 1200, anticipo: 1000 });
    nuevaDeuda(e.deudores, { nombre: "Manuel", concepto: "Impresiones", fecha: "2026-12-02", monto: 300 });
    nuevaDeuda(e.deudores, { nombre: "Ana", concepto: "Edición", fecha: "2026-12-03", monto: 500 });
    const g = cobrosPorGrupo(cobrosPendientes(e, HOY));
    expect(g.contrato.total).toBe(6000);
    expect(g.deuda.total).toBe(1000);
    expect(g.deuda.cuantos).toBe(2);
    expect(g.nota.total).toBe(0);
    const personas = deudasPorPersona(g.deuda.cobros);
    expect(personas.map((p) => [p.quien, p.resta, p.cobros.length])).toEqual([["Ana", 500, 1], ["Manuel", 500, 2]]);
    abonarDeuda(e.deudores[0], e.deudores[0].deudas[1], 100, "2026-12-05");
    const b = balance(e, "2026-12");
    expect([b.cobradoEventos, b.cobradoNotas, b.cobradoPersonas]).toEqual([4000, 0, 100]);
  });
});

describe("datos de la versión anterior", () => {
  it("lee un estado viejo, completa lo que falta y convierte objetos de Firebase en listas", () => {
    const viejo = {
      config: { negocio: "Montenegro Multimedia" },
      eventos: { 0: { id: "ev_9", cliente: "Luis", fecha: "2026-12-24", total: 500, abonos: { 0: { fecha: "x", monto: 100 } } } },
      campoDesconocido: { se: "conserva" },
    };
    const e = normalizarEstado(viejo);
    expect(Array.isArray(e.eventos)).toBe(true);
    expect(e.eventos[0].abonos).toHaveLength(1);
    expect(e.config.diasAlertaContrato).toBe(12);
    expect(e.paquetes.length).toBeGreaterThan(0);
    expect((e as Record<string, unknown>).campoDesconocido).toEqual({ se: "conserva" });
    expect(e.deudores).toEqual([]);
  });
});

describe("costos de maquila", () => {
  it("detecta insumos en lo que incluye un paquete", () => {
    const e = estadoInicial();
    const it = insumosDesdeTexto("1. [FOTO] 100 fotografías impresas tamaño 4x6 pulgadas\n2. [FOTO] 1 fotografía ampliada y enmarcada 16x20\n3. [VIDEO] memoria USB en estuche", e.catalogoMaquila);
    expect(it.map((i) => [i.cant, i.costo])).toEqual([[100, 2.5], [1, 420], [1, 95], [1, 140]]);
  });
});

describe("anticipo del contrato (2.7)", () => {
  const base = (extra: Partial<Evento> = {}): Evento => ({ id: "e1", cliente: "Ana", fecha: "2027-03-01", fechaCotizacion: "2027-01-02", total: 6000, abonos: [], ...extra }) as Evento;
  it("sin anticipo: no crea ningún pago y queda todo por cobrar", () => {
    const ev = base();
    fijarAnticipo(ev, "");
    expect(ev.abonos).toEqual([]);
    expect(ev.anticipo).toBe(0);
    expect(saldoBase(ev)).toBe(6000);
  });
  it("con anticipo: lo pone como primer pago con la nota de siempre", () => {
    const ev = base();
    fijarAnticipo(ev, 1500);
    expect(ev.abonos).toHaveLength(1);
    expect(ev.abonos![0]).toMatchObject({ monto: 1500, nota: NOTA_ANTICIPO, fecha: "2027-01-02" });
    expect(ev.saldo).toBe(4500);
  });
  it("al editar se cambia o se quita sin tocar los demás pagos", () => {
    const ev = base({ abonos: [{ id: "a1", fecha: "2027-01-02", monto: 3000, nota: NOTA_ANTICIPO }, { id: "a2", fecha: "2027-02-01", monto: 1000, nota: "Abono #2" }] });
    expect(anticipoDe(ev)).toEqual({ tiene: true, monto: 3000, otros: 1000 });
    fijarAnticipo(ev, 500);
    expect(ev.abonos!.map((a) => [a.id, a.monto])).toEqual([["a1", 500], ["a2", 1000]]);
    fijarAnticipo(ev, 0);
    expect(ev.abonos!.map((a) => a.id)).toEqual(["a2"]);
    expect(ev.saldo).toBe(5000);
  });
  it("si el primer pago no es anticipo, agregar uno lo pone antes y no cambia ese pago", () => {
    const ev = base({ abonos: [{ id: "a2", fecha: "2027-02-01", monto: 1000, nota: "Abono #1" }] });
    expect(anticipoDe(ev)).toEqual({ tiene: false, monto: 0, otros: 1000 });
    fijarAnticipo(ev, 2000);
    expect(ev.abonos!.map((a) => [a.nota, a.monto])).toEqual([[NOTA_ANTICIPO, 2000], ["Abono #1", 1000]]);
  });
  it("contratos viejos con solo el campo «anticipo» se leen y se pueden corregir", () => {
    const ev = base({ abonos: undefined, anticipo: 3250 });
    expect(anticipoDe(ev)).toMatchObject({ tiene: true, monto: 3250 });
    fijarAnticipo(ev, 0);
    expect(ev.abonos).toEqual([]);
    expect(ev.anticipo).toBe(0);
    expect(saldoBase(ev)).toBe(6000);
  });
});
