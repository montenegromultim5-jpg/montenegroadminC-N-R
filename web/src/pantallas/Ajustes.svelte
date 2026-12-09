<script lang="ts">
  // Ajustes: en computadora, índice a la izquierda y la sección a la derecha;
  // en el teléfono, primero el índice y cada sección en su propia pantalla.
  import { nav } from "../lib/ruta.svelte";
  import { IcoAtras, IcoSiguiente } from "../lib/ui/iconos";
  import Negocio from "./ajustes/Negocio.svelte";
  import Paquetes from "./ajustes/Paquetes.svelte";
  import Productos from "./ajustes/Productos.svelte";
  import Equipo from "./ajustes/Equipo.svelte";
  import Plantillas from "./ajustes/Plantillas.svelte";
  import NotasImpresora from "./ajustes/NotasImpresora.svelte";
  import Retrasos from "./ajustes/Retrasos.svelte";
  import Nube from "./ajustes/Nube.svelte";
  import Respaldo from "./ajustes/Respaldo.svelte";
  import Acerca from "./ajustes/Acerca.svelte";

  const SECCIONES = [
    { id: "negocio", nombre: "Datos del negocio", detalle: "Lo que se imprime en contratos y notas" },
    { id: "paquetes", nombre: "Paquetes", detalle: "Precio, horas, lo que incluye e inversión" },
    { id: "productos", nombre: "Productos de notas", detalle: "Lo que más vendes, a un toque" },
    { id: "equipo", nombre: "Equipo para rentar", detalle: "Qué tienes y cuántas piezas" },
    { id: "contratos", nombre: "Textos de contrato", detalle: "Plantillas y Google Docs" },
    { id: "notas", nombre: "Notas e impresora", detalle: "Folio y papel" },
    { id: "retrasos", nombre: "Retrasos", detalle: "Cuándo marcar un trabajo como atrasado" },
    { id: "nube", nombre: "Nube", detalle: "Mismos datos en computadora y teléfono" },
    { id: "respaldo", nombre: "Respaldo", detalle: "Descargar o cargar todos tus datos" },
    { id: "acerca", nombre: "Acerca de", detalle: "Versión y ayuda" },
  ] as const;

  const elegida = $derived(nav.actual.query.seccion || "");
  const actual = $derived(SECCIONES.find((s) => s.id === elegida) ?? SECCIONES[0]);
</script>

<div class="ajustes" class:con-seccion={Boolean(elegida)}>
  <h1>Ajustes</h1>
  <nav class="indice" aria-label="Secciones de ajustes">
    <ul>
      {#each SECCIONES as s (s.id)}
        <li>
          <a href="#/ajustes?seccion={s.id}" aria-current={actual.id === s.id ? "page" : undefined}>
            <span class="textos"><strong>{s.nombre}</strong><span>{s.detalle}</span></span>
            <IcoSiguiente aria-hidden="true" />
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <section class="contenido" aria-labelledby="t-seccion">
    <a class="volver btn btn-texto" href="#/ajustes"><IcoAtras aria-hidden="true" />Ajustes</a>
    <h2 id="t-seccion">{actual.nombre}</h2>
    {#if actual.id === "negocio"}<Negocio />
    {:else if actual.id === "paquetes"}<Paquetes />
    {:else if actual.id === "productos"}<Productos />
    {:else if actual.id === "equipo"}<Equipo />
    {:else if actual.id === "contratos"}<Plantillas />
    {:else if actual.id === "notas"}<NotasImpresora />
    {:else if actual.id === "retrasos"}<Retrasos />
    {:else if actual.id === "nube"}<Nube />
    {:else if actual.id === "respaldo"}<Respaldo />
    {:else}<Acerca />{/if}
  </section>
</div>

<style>
  .ajustes { display: grid; grid-template-columns: 17rem minmax(0, 1fr); grid-template-rows: auto 1fr; gap: var(--space-lg) var(--space-xl); align-items: start; }
  h1 { grid-column: 1 / -1; }
  .indice { position: sticky; top: var(--space-lg); }
  .indice ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3xs); }
  .indice a { display: flex; align-items: center; gap: var(--space-xs); padding: var(--space-xs) var(--space-sm); border-radius: var(--radius-control); color: var(--color-ink); text-decoration: none; }
  .indice a :global(svg) { width: 16px; height: 16px; flex-shrink: 0; margin-left: auto; color: var(--color-muted); display: none; }
  .textos { display: grid; gap: var(--space-3xs); min-width: 0; }
  .textos strong { font-size: var(--text-sm); }
  .textos span { font-size: var(--text-xs); color: var(--color-ink-2); }
  .indice a[aria-current="page"] { background: var(--color-accent-weak); }
  @media (hover: hover) { .indice a:hover:not([aria-current="page"]) { background: var(--color-paper-2); } }
  .contenido { display: grid; gap: var(--space-lg); min-width: 0; max-width: 52rem; }
  .contenido > h2 { font-size: var(--text-xl); }
  .volver { display: none; }

  @media (max-width: 60rem) {
    .ajustes { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); }
    .indice { position: static; }
    .indice ul { gap: 0; border-top: 1px solid var(--color-rule); }
    .indice li { border-bottom: 1px solid var(--color-rule); }
    .indice a { min-height: 60px; padding: var(--space-sm) 0; border-radius: 0; }
    .indice a[aria-current="page"] { background: transparent; }
    .indice a :global(svg) { display: block; }
    .textos strong { font-size: var(--text-md); }
    .textos span { font-size: var(--text-sm); }
    .ajustes:not(.con-seccion) .contenido { display: none; }
    .ajustes.con-seccion .indice { display: none; }
    .ajustes.con-seccion > h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .volver { display: inline-flex; justify-self: start; margin: 0 0 calc(-1 * var(--space-sm)) calc(-1 * var(--space-sm)); }
    .contenido > h2 { font-size: var(--text-2xl); letter-spacing: var(--tracking-display); }
  }
</style>
