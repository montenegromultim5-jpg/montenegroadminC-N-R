import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CSP_ESTATUS, CSP_PANEL, conPolitica, huellasDeScripts } from "../../../vite.seguridad.ts";
import { contrasenaSugerida, problemaContrasena } from "./cuenta";
import { reglasFirebase } from "./reglas";

describe("contraseñas nuevas", () => {
  it("pide 8 o más, con letras y números", () => {
    expect(problemaContrasena("ab12")).toMatch(/8 caracteres/);
    expect(problemaContrasena("abcdefghij")).toMatch(/letras y números/);
    expect(problemaContrasena("1234567890")).toMatch(/letras y números/);
  });
  it("rechaza las más usadas y las que llevan el correo", () => {
    expect(problemaContrasena("12345678a")).toMatch(/fácil/);
    expect(problemaContrasena("Montenegro2024")).toMatch(/fácil/);
    expect(problemaContrasena("aaaaaaaa1".slice(0, 8))).toMatch(/letras y números/);
    expect(problemaContrasena("gilberto2024", "gilberto@correo.mx")).toMatch(/correo/);
  });
  it("acepta una buena y las que sugiere la app", () => {
    expect(problemaContrasena("luz-video-4821", "pedro@correo.mx")).toBe("");
    for (let i = 0; i < 200; i++) expect(problemaContrasena(contrasenaSugerida())).toBe("");
  });
});

describe("política de seguridad de la página (CSP)", () => {
  const html = `<!doctype html><html><head><meta charset="UTF-8" /><script type="module">console.log("hola")</script><script src="x.js"></script></head><body><script>var a = 1;</script></body></html>`;
  it("calcula la huella de cada script incrustado (y no la de los que tienen src)", () => {
    const sha = (t: string) => `'sha256-${createHash("sha256").update(t).digest("base64")}'`;
    expect(huellasDeScripts(html)).toEqual([sha('console.log("hola")'), sha("var a = 1;")]);
  });
  it("va al inicio de <head>, solo deja hablar con Firebase y Google, y no permite incrustar plugins", () => {
    const r = conPolitica(html, CSP_PANEL);
    expect(r.indexOf('http-equiv="Content-Security-Policy"')).toBeLessThan(r.indexOf("<script"));
    const csp = r.match(/content="([^"]+)"/)![1];
    expect(csp).toMatch(/script-src 'self' https:\/\/montenegromultim5-jpg\.github\.io 'sha256-/);
    expect(csp).not.toMatch(/unsafe-inline[^;]*;[^;]*script|script-src[^;]*unsafe/);
    expect(csp).toMatch(/connect-src [^;]*identitytoolkit\.googleapis\.com/);
    expect(csp).toMatch(/object-src 'none'/);
    expect(conPolitica(html, CSP_ESTATUS)).toMatch(/connect-src https:\/\/\*\.firebaseio\.com https:\/\/\*\.firebasedatabase\.app;/);
  });
});

describe("reglas", () => {
  it("una cuenta ajena no puede ver quién es el administrador", () => {
    const r = JSON.parse(reglasFirebase("uidAdmin123")).rules.equipo.admin[".read"] as string;
    expect(r).toContain("data.val() === auth.uid");
    expect(r).toContain("equipo/miembros/");
    expect(r).not.toBe("auth != null");
  });
});

describe("actualizaciones (2.7)", async () => {
  const { compararVersiones, esMasNueva, leerInfo } = await import("../app/version");
  const buena = { version: "2.7.0", versionCode: 977000, fecha: "2027-01-02", apk: "descargas/Montenegro-v2.7.0.apk", sha256: "a".repeat(64), tamano: 5_000_000, novedades: ["Uno"] };
  it("compara versiones por número, no como texto", () => {
    expect(compararVersiones("2.10.0", "2.9.9")).toBe(1);
    expect(compararVersiones("2.7.0", "2.7.0")).toBe(0);
    expect(compararVersiones("2.6.0", "2.7.0")).toBe(-1);
  });
  it("en la app compara la compilación; en la página, la versión", () => {
    const info = leerInfo(buena)!;
    expect(esMasNueva(info, { version: "2.7.0", versionCode: 976191 })).toBe(true);
    expect(esMasNueva(info, { version: "2.7.0", versionCode: 977000 })).toBe(false);
    expect(esMasNueva(info, { version: "2.6.0" })).toBe(true);
    expect(esMasNueva(info, { version: "2.7.0" })).toBe(false);
  });
  it("rechaza un archivo de versión con datos raros (otra dirección, huella mala)", () => {
    expect(leerInfo(buena)).not.toBeNull();
    expect(leerInfo({ ...buena, apk: "https://otro-sitio.com/x.apk" })).toBeNull();
    expect(leerInfo({ ...buena, apk: "descargas/../../x.apk" })).toBeNull();
    expect(leerInfo({ ...buena, apk: "descargas/x.exe" })).toBeNull();
    expect(leerInfo({ ...buena, sha256: "123" })).toBeNull();
    expect(leerInfo({ ...buena, version: "dos" })).toBeNull();
    expect(leerInfo({ ...buena, versionCode: -1 })).toBeNull();
    expect(leerInfo(null)).toBeNull();
  });
  it("la página puede leer el archivo de versión publicado (CSP)", () => {
    expect(CSP_PANEL["connect-src"]).toContain("https://montenegromultim5-jpg.github.io");
  });
});
