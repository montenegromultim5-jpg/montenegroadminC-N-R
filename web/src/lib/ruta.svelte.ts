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

class Navegacion {
  actual = $state<Ruta>(leer());
  constructor() {
    window.addEventListener("hashchange", () => {
      this.actual = leer();
    });
  }
}

export const nav = new Navegacion();

export function ir(camino: string, query?: Record<string, string | undefined>, reemplazar = false): void {
  const q = query
    ? Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";
  const destino = "#" + (camino.startsWith("/") ? camino : "/" + camino) + (q ? "?" + q : "");
  if (reemplazar) history.replaceState(null, "", destino);
  else history.pushState(null, "", destino);
  nav.actual = leer();
  if (!reemplazar) window.scrollTo({ top: 0 });
}

/** Cambia filtros de la vista actual sin crear un paso más en el historial. */
export function cambiarQuery(cambios: Record<string, string | undefined>): void {
  ir("/" + nav.actual.partes.join("/"), { ...nav.actual.query, ...cambios }, true);
}

export function regresar(respaldo = "/"): void {
  if (history.length > 1 && location.hash && location.hash !== "#/") history.back();
  else ir(respaldo);
}
