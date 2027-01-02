// Navegación por "#/pantalla/detalle?filtro=...": cada vista tiene su dirección,
// así funcionan el botón atrás del teléfono y del navegador, y los filtros se conservan.

export interface Ruta {
  partes: string[];
  query: Record<string, string>;
}

function leer(): Ruta {
  const h = decodeURI(location.hash.replace(/^#/, "")) || "/";
  const [camino, consulta = ""] = h.split("?");
  const query: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(consulta)) query[k] = v;
  return { partes: camino.split("/").filter(Boolean), query };
}

/**
 * Una pantalla con cambios sin guardar (el editor de contratos) se «protege»: si intentas irte con la flecha,
 * el menú, el botón atrás del teléfono o cerrando la pestaña, primero se pregunta (SalirSinGuardar.svelte).
 */
export interface Protector {
  /** ¿Hay algo escrito que se perdería? */
  sucio: () => boolean;
  /** Dirección de la pantalla protegida (location.hash al abrirla) */
  hash: string;
  titulo: string;
  texto: string;
  /** Guardar desde la pregunta (la pantalla valida y, si todo está bien, se va sola a donde corresponda) */
  guardar?: () => void;
  /** Al salir sin guardar (p. ej., borrar el borrador) */
  alSalir?: () => void;
}

const mismo = (a: string, b: string) => decodeURI(a.replace(/^#/, "") || "/") === decodeURI(b.replace(/^#/, "") || "/");

class Navegacion {
  actual = $state<Ruta>(leer());
  protector = $state<Protector | null>(null);
  /** Salida que espera respuesta: a dónde se quería ir */
  salida = $state<{ destino: string; reemplazar: boolean } | null>(null);
  constructor() {
    window.addEventListener("hashchange", () => {
      const p = this.protector;
      if (p && !mismo(location.hash, p.hash) && p.sucio()) {
        // Se regresa la dirección a la pantalla protegida y se pregunta antes de irse
        const destino = location.hash || "#/";
        history.pushState(null, "", p.hash);
        this.salida = { destino, reemplazar: true };
        return;
      }
      this.actual = leer();
    });
    // Cerrar la pestaña o recargar: el navegador muestra su propia pregunta
    window.addEventListener("beforeunload", (e) => {
      if (this.protector?.sucio()) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }
}

export const nav = new Navegacion();

function destinoDe(camino: string, query?: Record<string, string | undefined>): string {
  const q = query
    ? Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";
  return "#" + (camino.startsWith("/") ? camino : "/" + camino) + (q ? "?" + q : "");
}

function navegar(destino: string, reemplazar: boolean): void {
  if (reemplazar) history.replaceState(null, "", destino);
  else history.pushState(null, "", destino);
  nav.actual = leer();
  if (!reemplazar) window.scrollTo({ top: 0 });
}

export function ir(camino: string, query?: Record<string, string | undefined>, reemplazar = false): void {
  const destino = destinoDe(camino, query);
  const p = nav.protector;
  if (p && !mismo(destino, p.hash) && p.sucio()) {
    nav.salida = { destino, reemplazar };
    return;
  }
  navegar(destino, reemplazar);
}

/** La pantalla protegida ya guardó (o se cierra): deja de preguntar. */
export function soltarProteccion(p: Protector): void {
  if (nav.protector === p) nav.protector = null;
}

/** Respuesta a «¿Salir sin guardar?» */
export function salirSinGuardar(): void {
  const s = nav.salida;
  const p = nav.protector;
  nav.salida = null;
  nav.protector = null;
  p?.alSalir?.();
  if (s) navegar(s.destino, s.reemplazar);
}

export function seguirEditando(): void {
  nav.salida = null;
}

export function guardarDesdePregunta(): void {
  const p = nav.protector;
  nav.salida = null;
  p?.guardar?.();
}

/** Cambia filtros de la vista actual sin crear un paso más en el historial. */
export function cambiarQuery(cambios: Record<string, string | undefined>): void {
  ir("/" + nav.actual.partes.join("/"), { ...nav.actual.query, ...cambios }, true);
}

export function regresar(respaldo = "/"): void {
  if (history.length > 1 && location.hash && location.hash !== "#/") history.back();
  else ir(respaldo);
}
