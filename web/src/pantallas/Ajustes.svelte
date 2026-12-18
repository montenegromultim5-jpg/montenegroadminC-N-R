<script lang="ts">
  // Ajustes: en computadora, índice a la izquierda y la sección a la derecha;
  // en el teléfono, primero el índice y cada sección en su propia pantalla.
  import { nav } from "../lib/ruta.svelte";
  import Titulo from "../lib/ui/Titulo.svelte";
  import { claseTono } from "../lib/ui/tonos";
  import {
    IcoAjustes, IcoAtras, IcoContratos, IcoEquipo, IcoInfo, IcoNegocio, IcoNotas, IcoNube, IcoPaquetes, IcoProductos, IcoReloj, IcoSeguro, IcoSiguiente, IcoCuenta, IcoQr,
  } from "../lib/ui/iconos";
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
  import Cuentas from "./ajustes/Cuentas.svelte";
  import Portal from "./ajustes/Portal.svelte";

  const SECCIONES = [
    { id: "negocio", nombre: "Datos del negocio", detalle: "Lo que se imprime en contratos y notas", Ico: IcoNegocio, tono: "turquesa" },
    { id: "paquetes", nombre: "Paquetes", detalle: "Precio, horas, lo que incluye e inversión", Ico: IcoPaquetes, tono: "violeta" },
    { id: "productos", nombre: "Productos de notas", detalle: "Lo que más vendes, a un toque", Ico: IcoProductos, tono: "naranja" },
    { id: "equipo", nombre: "Equipo para rentar", detalle: "Qué tienes y cuántas piezas", Ico: IcoEquipo, tono: "azul" },
    { id: "contratos", nombre: "Textos de contrato", detalle: "Plantillas y Google Docs", Ico: IcoContratos, tono: "turquesa" },
    { id: "notas", nombre: "Notas e impresora", detalle: "Folio y papel", Ico: IcoNotas, tono: "naranja" },
    { id: "retrasos", nombre: "Retrasos", detalle: "Cuándo marcar un trabajo como atrasado", Ico: IcoReloj, tono: "ambar" },
    { id: "cuentas", nombre: "Cuentas", detalle: "Tu contraseña y tus colaboradores", Ico: IcoCuenta, tono: "rosa" },
    { id: "portal", nombre: "Portal de clientes", detalle: "QR para ver el avance del trabajo", Ico: IcoQr, tono: "azul" },
    { id: "nube", nombre: "Nube", detalle: "Mismos datos en computadora y teléfono", Ico: IcoNube, tono: "azul" },
    { id: "respaldo", nombre: "Respaldo", detalle: "Descargar o cargar todos tus datos", Ico: IcoSeguro, tono: "verde" },
    { id: "acerca", nombre: "Acerca de", detalle: "Versión y ayuda", Ico: IcoInfo, tono: "gris" },
  ] as const;

  const elegida = $derived(nav.actual.query.seccion || "");
  const actual = $derived(SECCIONES.find((s) => s.id === elegida) ?? SECCIONES[0]);
</script>

<div class="ajustes" class:con-seccion={Boolean(elegida)}>
  <div class="cabeza-ajustes"><Titulo Ico={IcoAjustes} titulo="Ajustes">{#snippet sub()}Tu negocio, paquetes, textos, cuentas, nube y respaldo{/snippet}</Titulo></div>
  <nav class="indice" aria-label="Secciones de ajustes">
    <ul>
      {#each SECCIONES as s (s.id)}
        <li>
          <a class={claseTono(s.tono)} href="#/ajustes?seccion={s.id}" aria-current={actual.id === s.id ? "page" : undefined}>
            <span class="insignia chica" class:llena={actual.id === s.id} aria-hidden="true"><s.Ico /></span>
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
    {:else if actual.id === "cuentas"}<Cuentas />
    {:else if actual.id === "portal"}<Portal />
    {:else if actual.id === "nube"}<Nube />
    {:else if actual.id === "respaldo"}<Respaldo />
    {:else}<Acerca />{/if}
  </section>
</div>

<style>
  .ajustes { display: grid; grid-template-columns: 17rem minmax(0, 1fr); grid-template-rows: auto 1fr; gap: var(--space-lg) var(--space-xl); align-items: start; }
  .cabeza-ajustes { grid-column: 1 / -1; }
  .cabeza-ajustes :global(.titulo-pantalla) { margin-bottom: 0; }
  .indice { position: sticky; top: var(--space-lg); }
  .indice ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3xs); }
  .indice a { display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-xs) var(--space-sm); border-radius: var(--radius-control); color: var(--color-ink); text-decoration: none; }
  .indice a > :global(svg) { width: 16px; height: 16px; flex-shrink: 0; margin-left: auto; color: var(--color-muted); display: none; }
  .textos { display: grid; gap: var(--space-3xs); min-width: 0; }
  .textos strong { font-size: var(--text-sm); }
  .textos span { font-size: var(--text-xs); color: var(--color-ink-2); }
  .indice a[aria-current="page"] { background: var(--tono-suave); }
  @media (hover: hover) { .indice a:hover:not([aria-current="page"]) { background: var(--color-card); } }
  .contenido { display: grid; gap: var(--space-lg); min-width: 0; max-width: 52rem; }
  .contenido > h2 { font-size: var(--text-xl); }
  .volver { display: none; }

  @media (max-width: 60rem) {
    .ajustes { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); }
    .indice { position: static; }
    .indice ul { gap: var(--space-xs); }
    .indice a { min-height: 64px; padding: var(--space-sm); border-radius: var(--radius-card); background: var(--color-card); border: 1px solid var(--color-line); box-shadow: var(--shadow-card); }
    .indice a[aria-current="page"] { background: var(--color-card); }
    .indice a .insignia { background: var(--tono); color: var(--color-accent-ink); }
    .indice a > :global(svg) { display: block; }
    .textos strong { font-size: var(--text-md); }
    .textos span { font-size: var(--text-sm); }
    .ajustes:not(.con-seccion) .contenido { display: none; }
    .ajustes.con-seccion .indice { display: none; }
    .ajustes.con-seccion > .cabeza-ajustes { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .volver { display: inline-flex; justify-self: start; margin: 0 0 calc(-1 * var(--space-sm)) calc(-1 * var(--space-sm)); }
    .contenido > h2 { font-size: var(--text-2xl); letter-spacing: var(--tracking-display); }
  }
</style>
