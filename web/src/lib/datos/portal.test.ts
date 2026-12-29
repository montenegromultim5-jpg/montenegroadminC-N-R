import { describe, expect, it } from "vitest";
import { configInicial } from "../dominio/predeterminados";
import type { Evento, Nota } from "../dominio/tipos";
import { codigoNuevo, estatusDeContrato, estatusDeNota, urlEstatus, PAGINA_ESTATUS_DEFAULT } from "./portal.svelte";
import { reglasFirebase } from "./reglas";

const contrato: Evento = {
  id: "ev1",
  cliente: "Ana María López",
  telefono: "7130000000",
  fecha: "2026-12-12",
  fechaSesion: "2026-12-05",
  horaSesion: "16:00",
  paqueteNombre: "Paquete Oro",
  detalles: "1. [FOTO] 100 fotografías impresas\n2. [VIDEO] Video editado",
  total: 10000,
  abonos: [{ fecha: "2026-11-01", monto: 4000, nota: "Anticipo" }],
  estadoMaterial: "proceso",
  _mod: 123,
};

const nota: Nota = {
  id: "n1",
  folio: "F-0007",
  fecha: "2026-12-10",
  cliente: "Cliente Mostrador",
  items: [{ cant: 2, desc: "Foto 4x6", precio: 10 }, { cant: 1, desc: "", precio: 0 }],
  subtotal: 20,
  total: 20,
  anticipo: 5,
  saldo: 15,
  estado: "listo",
};

describe("portal de clientes", () => {
  it("el contrato publica solo el primer nombre, la etapa, lo que incluye y los pagos", () => {
    const e = estatusDeContrato(contrato, configInicial(), "uid1");
    expect(e.cliente).toBe("Ana");
    expect(e.de).toBe("uid1");
    expect(e.paso).toBe(1);
    expect(e.pasos[1][0]).toBe("En edición");
    expect(e.incluye).toEqual({ foto: ["100 fotografías impresas"], video: ["Video editado"] });
    expect(e.dinero).toEqual({ total: 10000, pagado: 4000, resta: 6000, pagos: [{ f: "2026-11-01", m: 4000 }] });
    expect(e.sesion).toBe("2026-12-05");
    expect(JSON.stringify(e)).not.toContain("7130000000");
    expect(JSON.stringify(e)).not.toContain("López");
  });

  it("sin saldo: no se publica lo pagado", () => {
    const e = estatusDeContrato(contrato, { ...configInicial(), portalSaldo: false }, "");
    expect(e.dinero).toBeUndefined();
  });

  it("la nota de mostrador no muestra nombre y quita renglones vacíos", () => {
    const e = estatusDeNota(nota, configInicial(), "");
    expect(e.cliente).toBe("");
    expect(e.productos).toEqual([{ c: 2, d: "Foto 4x6" }]);
    expect(e.paso).toBe(2);
    expect(e.dinero?.resta).toBe(15);
    expect(e.titulo).toBe("Nota F-0007");
  });

  it("códigos de 10 letras sin caracteres confusos", () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = codigoNuevo();
      expect(c).toMatch(/^[2-9a-km-np-zA-HJ-NP-Z]{10}$/);
      vistos.add(c);
    }
    expect(vistos.size).toBe(200);
  });

  it("la dirección del QR agrega la base solo si no es la de siempre", () => {
    const cfg = configInicial();
    expect(urlEstatus("abc234XYZ9", cfg, "https://moneteadmin-default-rtdb.firebaseio.com")).toBe(PAGINA_ESTATUS_DEFAULT + "?c=abc234XYZ9");
    expect(urlEstatus("abc234XYZ9", cfg, "https://otra-base.firebaseio.com")).toBe(PAGINA_ESTATUS_DEFAULT + "?c=abc234XYZ9&b=otra-base.firebaseio.com");
    expect(urlEstatus("abc234XYZ9", { ...cfg, paginaEstatus: "https://midominio.mx/estatus" }, "")).toBe("https://midominio.mx/estatus/?c=abc234XYZ9");
  });
});

describe("reglas de Firebase", () => {
  it("son JSON válido con el uid del administrador y no aceptan caracteres raros", () => {
    const r = JSON.parse(reglasFirebase("AbC123_x'; .read"));
    const texto = JSON.stringify(r);
    expect(texto).toContain("auth.uid === 'AbC123_xread'");
    expect(r.rules.montenegro_suite[".read"]).toContain("auth != null");
    expect(r.rules.estatus.$codigo[".read"]).toBe("$codigo.matches(/^[A-Za-z0-9]{10,40}$/)");
    expect(r.rules.estatus[".read"]).toBeUndefined();
    expect(r.rules.equipo.publico[".read"]).toBe(true);
    expect([r.rules[".read"], r.rules[".write"]]).toEqual([false, false]);
  });
  it("los códigos que hace la app cumplen el formato que piden las reglas", () => {
    for (let i = 0; i < 50; i++) expect(codigoNuevo()).toMatch(/^[A-Za-z0-9]{10,40}$/);
  });

  it("el admin puede leer de una vez lo que escucha completo (solicitudes, agenda, miembros)", () => {
    const r = JSON.parse(reglasFirebase("Admin1"));
    for (const ruta of ["solicitudes", "agenda", "miembros"]) expect(r.rules.equipo[ruta][".read"]).toContain("auth.uid === 'Admin1'");
  });
});
