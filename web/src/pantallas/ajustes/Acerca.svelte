<script lang="ts">
  import { version } from "../../../package.json";
  import { ES_APP } from "../../lib/app/puente";
  import { actualizacion as a } from "../../lib/app/actualizacion.svelte";

  const buscando = $derived(a.estado === "buscando");
</script>

<dl class="datos">
  <div><dt>Versión</dt><dd class="num">{version}{#if a.app} <span class="tenue">(compilación {a.app.versionCode})</span>{/if}</dd></div>
  <div><dt>Funcionando como</dt><dd>{ES_APP ? "App de Android" : "Página web"}</dd></div>
  <div><dt>Tus datos</dt><dd>En este dispositivo y, si la conectas, en tu nube de Firebase.</dd></div>
</dl>

<section class="seccion" aria-labelledby="t-act">
  <h3 id="t-act">Actualizaciones</h3>
  <p class="tenue pequeno">
    {ES_APP
      ? "La app revisa sola si hay versión nueva y te avisa arriba de la pantalla. Se instala encima, sin desinstalar y sin perder tus datos."
      : "La página revisa sola si hay versión nueva y te avisa arriba de la pantalla."}
  </p>
  <div class="fila">
    <button type="button" class="btn btn-secundario btn-chico" disabled={buscando || a.estado === "descargando"} aria-busy={buscando} onclick={() => a.buscar(true)}>{buscando ? "Buscando…" : "Buscar actualización"}</button>
    <span class="pequeno" role="status">
      {#if a.estado === "al-dia"}Tienes la versión más nueva.
      {:else if a.info && a.estado !== "buscando"}Hay una versión nueva: {a.info.version}. El aviso está arriba.
      {:else if a.estado === "error" && a.error}<span class="error">{a.error}</span>{/if}
    </span>
  </div>
</section>

<section class="seccion" aria-labelledby="t-nuevo">
  <h3 id="t-nuevo">Qué cambió en la versión 2</h3>
  <ul class="lista">
    <li>Inicio con la agenda de los próximos 14 días y lo que falta por cobrar.</li>
    <li>Cobros junta en un solo lugar lo que deben contratos, notas y las deudas que anotas.</li>
    <li>Contratos con etapas de producción, pagos, recargos y vista previa antes de imprimir.</li>
    <li>La nube ya no pisa cambios: si editas en la computadora y en el teléfono a la vez, se juntan.</li>
    <li>Cada pantalla tiene su dirección: el botón atrás del teléfono funciona como esperas.</li>
    <li>Diseño nuevo con los colores de tu logo, hecho para leerse bien en el teléfono.</li>
  </ul>
</section>

<section class="seccion" aria-labelledby="t-ayuda">
  <h3 id="t-ayuda">Si algo no se ve bien</h3>
  <ul class="lista">
    <li>Revisa en Nube que diga “Sincronizado”. Si no, toca “Volver a conectar”.</li>
    <li>Descarga un respaldo en Respaldo antes de cambios grandes.</li>
    <li>Usa esta misma versión en todos tus dispositivos.</li>
    {#if !ES_APP}
      <li>Para exportar un contrato a Word o Google Docs, abre la <a href="version-anterior/">versión anterior</a>: usa tus mismos datos.</li>
    {/if}
  </ul>
</section>

<style>
  h3 { font-size: var(--text-md); }
  .fila { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-sm); margin-top: var(--space-xs); }
  .error { color: var(--color-error); }
  .datos { display: grid; gap: var(--space-sm); margin: 0; }
  .datos div { display: grid; grid-template-columns: 10rem minmax(0, 1fr); gap: var(--space-md); }
  .datos dt { color: var(--color-ink-2); }
  .datos dd { margin: 0; }
  .lista { margin: 0; padding-left: var(--space-lg); display: grid; gap: var(--space-xs); max-width: 70ch; }
  @media (max-width: 40rem) { .datos div { grid-template-columns: minmax(0, 1fr); gap: var(--space-3xs); } }
</style>
