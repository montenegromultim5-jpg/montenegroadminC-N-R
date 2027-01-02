<script lang="ts">
  // Aviso de versión nueva: en la app la descarga e instala; en la página solo recarga.
  import { actualizacion as a, tamanoLegible } from "../lib/app/actualizacion.svelte";
  import { ES_APP } from "../lib/app/puente";

  const boton = $derived(
    a.estado === "descargando"
      ? `Descargando… ${Math.round(a.progreso * 100)}%`
      : a.estado === "instalando"
        ? "Abriendo…"
        : ES_APP
          ? a.estado === "lista" ? "Instalar" : a.estado === "error" ? "Intentar de nuevo" : "Actualizar"
          : a.desdeArchivo ? "Abrir la versión nueva" : "Cargar la versión nueva",
  );
  const ocupado = $derived(a.estado === "descargando" || a.estado === "instalando");
</script>

{#if a.aviso && a.info}
  <section class="aviso" aria-labelledby="av-act-t" aria-live="polite">
    <div class="texto">
      <h2 id="av-act-t">Hay una versión nueva: {a.info.version}</h2>
      {#if a.info.novedades.length}
        <ul>
          {#each a.info.novedades.slice(0, 4) as n (n)}<li>{n}</li>{/each}
        </ul>
      {/if}
      {#if ES_APP}
        <p class="pequeno">
          {#if a.estado === "lista"}Ya está descargada. Android te va a preguntar «¿Actualizar esta app?»: toca Actualizar. Tus datos se quedan igual.
          {:else}Se instala encima de la que tienes, sin desinstalar y sin perder tus datos{a.info.tamano ? ` (${tamanoLegible(a.info.tamano)})` : ""}.{/if}
          {#if a.app && !a.app.puedeInstalar && a.estado !== "descargando"} La primera vez Android te pide activar «Permitir de esta fuente» para Montenegro; actívalo y regresa.{/if}
        </p>
      {/if}
      {#if a.estado === "descargando"}
        <div class="barra" role="progressbar" aria-label="Descarga de la actualización" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(a.progreso * 100)}>
          <span style:width="{Math.round(a.progreso * 100)}%"></span>
        </div>
      {/if}
      {#if a.error}<p class="error pequeno" role="alert">{a.error}</p>{/if}
    </div>
    <div class="acciones">
      <button type="button" class="btn btn-primario btn-chico" disabled={ocupado} aria-busy={ocupado} onclick={() => a.actualizar()}>{boton}</button>
      {#if !ocupado}<button type="button" class="btn btn-texto btn-chico" onclick={() => a.despues()}>Después</button>{/if}
    </div>
  </section>
{/if}

<style>
  .aviso { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--space-sm) var(--space-md); margin-bottom: var(--space-md); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-card); background: var(--color-card); border: 1px solid color-mix(in oklab, var(--color-accent) 45%, transparent); box-shadow: inset 4px 0 0 var(--color-accent); }
  .texto { flex: 1 1 18rem; min-width: 0; display: grid; gap: var(--space-2xs); }
  h2 { margin: 0; font-size: var(--text-md); }
  ul { margin: 0; padding-left: var(--space-lg); font-size: var(--text-sm); color: var(--color-ink-2); }
  p { margin: 0; }
  .error { color: var(--color-error); }
  .acciones { display: flex; flex-wrap: wrap; gap: var(--space-xs); align-items: center; }
  .barra { height: 6px; border-radius: 999px; background: var(--color-paper-2); overflow: hidden; }
  .barra span { display: block; height: 100%; background: var(--color-accent); transition: width 0.3s; }
</style>
