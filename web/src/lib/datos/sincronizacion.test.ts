// Dos dispositivos contra una nube falsa en memoria (misma API REST + EventSource que Firebase).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Almacen } from "./almacen.svelte";

type Oyente = { put: ((ev: MessageEvent) => void)[]; patch: ((ev: MessageEvent) => void)[] };

class NubeFalsa {
  datos: Record<string, unknown> | null = null;
  oyentes: Oyente[] = [];
  escrituras = 0;
  leer(ruta: string[]): unknown {
    let v: unknown = this.datos;
    for (const s of ruta) v = v && typeof v === "object" ? (v as Record<string, unknown>)[s] : undefined;
    return v === undefined ? null : JSON.parse(JSON.stringify(v));
  }
  escribir(ruta: string[], valor: unknown) {
    this.escrituras++;
    if (ruta.length === 0) this.datos = valor as Record<string, unknown>;
    else {
      this.datos = this.datos || {};
      let o = this.datos as Record<string, unknown>;
      for (const s of ruta.slice(0, -1)) o = (o[s] = (o[s] as Record<string, unknown>) || {}) as Record<string, unknown>;
      o[ruta[ruta.length - 1]] = valor;
    }
    const path = "/" + ruta.join("/");
    for (const o of this.oyentes) for (const f of o.put) f(new MessageEvent("put", { data: JSON.stringify({ path: path === "/" ? "/" : path, data: valor }) }));
  }
}

let nube: NubeFalsa;

beforeEach(() => {
  nube = new NubeFalsa();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const ruta = u.pathname.replace(/\.json$/, "").split("/").filter(Boolean).slice(1); // quita "montenegro_suite"
    if (init?.method === "PUT") {
      nube.escribir(ruta, JSON.parse(String(init.body)));
      return new Response("{}", { status: 200 });
    }
    return new Response(JSON.stringify(nube.leer(ruta)), { status: 200 });
  });
  vi.stubGlobal(
    "EventSource",
    class {
      static CLOSED = 2;
      readyState = 1;
      oy: Oyente = { put: [], patch: [] };
      onerror: (() => void) | null = null;
      constructor() {
        nube.oyentes.push(this.oy);
      }
      addEventListener(t: string, f: (ev: MessageEvent) => void) {
        if (t === "put" || t === "patch") this.oy[t].push(f);
      }
      close() {
        nube.oyentes = nube.oyentes.filter((o) => o !== this.oy);
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const URL_NUBE = "https://prueba-default-rtdb.firebaseio.com";

describe("sincronización entre dos dispositivos", () => {
  it("un cambio en cada dispositivo termina en los dos y en la nube", async () => {
    const pc = new Almacen();
    pc.cargar();
    pc.estado.eventos.push({ id: "ev_a", cliente: "Ana", fecha: "2026-12-20", total: 5000, telefono: "" });
    await pc.conectar(URL_NUBE); // la nube estaba vacía: sube todo

    const cel = new Almacen();
    cel.cargar();
    await cel.conectar(URL_NUBE); // adopta lo de la nube
    expect(cel.estado.eventos.map((e) => e.id)).toEqual(["ev_a"]);

    // Al mismo tiempo: la PC registra una renta y el celular un abono al contrato
    pc.estado.rentas.push({ id: "r1", cliente: "Manuel", fecha: "2026-12-21", total: 1200, equipo: { eq1: 1 } });
    pc.guardar();
    cel.estado.eventos[0].abonos = [{ id: "ab1", fecha: "2026-12-08", monto: 1000 }];
    cel.guardar();
    await esperar(2500);

    for (const d of [pc, cel]) {
      expect(d.estado.rentas.map((r) => r.id)).toEqual(["r1"]);
      expect(d.estado.eventos[0].abonos?.map((a) => a.monto)).toEqual([1000]);
    }
    expect((nube.datos!.eventos as { abonos: unknown[] }[])[0].abonos).toHaveLength(1);
    expect((nube.datos!.rentas as unknown[]).length).toBe(1);
    expect(typeof nube.datos!.updatedAt).toBe("number");
  }, 10_000);

  it("si la versión anterior sube todo el estado, el panel nuevo lo recibe", async () => {
    nube.datos = { eventos: [{ id: "ev_x", cliente: "Luis", fecha: "2026-12-24", total: 900 }], updatedAt: 1 };
    const cel = new Almacen();
    cel.cargar();
    await cel.conectar(URL_NUBE);
    // La versión anterior hace PUT del estado completo
    nube.escribir([], { ...nube.datos, eventos: [{ id: "ev_x", cliente: "Luis Pérez", fecha: "2026-12-24", total: 900 }], updatedAt: 2 });
    await esperar(50);
    expect(cel.estado.eventos[0].cliente).toBe("Luis Pérez");
  }, 10_000);
});
