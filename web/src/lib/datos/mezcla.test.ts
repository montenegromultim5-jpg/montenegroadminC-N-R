import { describe, expect, it } from "vitest";
import { baseDesde, clavesCambiadas, huella, jsonEstable, mezclarClave } from "./mezcla";

const ev = (id: string, extra: Record<string, unknown> = {}) => ({ id, cliente: "Cliente " + id, fecha: "2026-12-20", total: 1000, ...extra });

describe("huella", () => {
  it("no depende del orden de las llaves", () => {
    expect(jsonEstable({ b: 1, a: 2 })).toBe(jsonEstable({ a: 2, b: 1 }));
    expect(huella({ b: 1, a: [1, { y: 2, x: 1 }] })).toBe(huella({ a: [1, { x: 1, y: 2 }], b: 1 }));
  });
  it("distingue valores distintos", () => {
    expect(huella({ a: 1 })).not.toBe(huella({ a: 2 }));
  });
});

describe("mezcla de contratos entre dos dispositivos", () => {
  const base0 = { eventos: [ev("a"), ev("b")] };
  const base = baseDesde(base0);

  it("conserva lo que cada dispositivo cambió en registros distintos", () => {
    const local = [ev("a", { total: 1500 }), ev("b")];
    const remoto = [ev("a"), ev("b", { cliente: "Beto" })];
    const r = mezclarClave("eventos", base.eventos, local, remoto) as ReturnType<typeof ev>[];
    expect(r.find((e) => e.id === "a")!.total).toBe(1500);
    expect(r.find((e) => e.id === "b")!.cliente).toBe("Beto");
  });

  it("suma contratos nuevos de los dos lados", () => {
    const local = [ev("a"), ev("b"), ev("c")];
    const remoto = [ev("a"), ev("b"), ev("d")];
    const r = mezclarClave("eventos", base.eventos, local, remoto) as { id: string }[];
    expect(r.map((e) => e.id).sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("respeta lo que se borró en otro dispositivo", () => {
    const local = [ev("a"), ev("b")];
    const remoto = [ev("a")];
    const r = mezclarClave("eventos", base.eventos, local, remoto) as { id: string }[];
    expect(r.map((e) => e.id)).toEqual(["a"]);
  });

  it("no revive lo que borré aquí si allá no lo tocaron", () => {
    const local = [ev("b")];
    const remoto = [ev("a"), ev("b")];
    const r = mezclarClave("eventos", base.eventos, local, remoto) as { id: string }[];
    expect(r.map((e) => e.id)).toEqual(["b"]);
  });

  it("si lo borraron allá pero aquí lo edité, se conserva la edición", () => {
    const local = [ev("a"), ev("b", { total: 2000 })];
    const remoto = [ev("a")];
    const r = mezclarClave("eventos", base.eventos, local, remoto) as ReturnType<typeof ev>[];
    expect(r.find((e) => e.id === "b")!.total).toBe(2000);
  });

  it("si el mismo contrato cambió en los dos, gana la edición más reciente", () => {
    const local = [ev("a", { total: 1100, _mod: 100 }), ev("b")];
    const remoto = [ev("a", { total: 1200, _mod: 200 }), ev("b")];
    const r = mezclarClave("eventos", base.eventos, local, remoto) as ReturnType<typeof ev>[];
    expect(r.find((e) => e.id === "a")!.total).toBe(1200);
  });

  it("si la nube no cambió, se queda lo local tal cual", () => {
    const local = [ev("a", { total: 9 })];
    expect(mezclarClave("eventos", base.eventos, local, base0.eventos)).toBe(local);
  });
});

describe("config y valores de un bloque", () => {
  it("mezcla los ajustes campo por campo", () => {
    const b = baseDesde({ config: { negocio: "M", siguienteFolio: 5, diasAlertaNota: 5 } });
    const r = mezclarClave("config", b.config, { negocio: "M", siguienteFolio: 6, diasAlertaNota: 5 }, { negocio: "Montenegro", siguienteFolio: 5, diasAlertaNota: 5 }) as Record<string, unknown>;
    expect(r).toEqual({ negocio: "Montenegro", siguienteFolio: 6, diasAlertaNota: 5 });
  });
  it("detecta qué claves cambiaron desde la última sincronización", () => {
    const b = baseDesde({ eventos: [ev("a")], rentas: [] });
    expect(clavesCambiadas({ eventos: [ev("a")], rentas: [{ id: "r1" }], updatedAt: 5 }, b)).toEqual(["rentas"]);
  });
});
