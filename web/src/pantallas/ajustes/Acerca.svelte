<script lang="ts">
  import { version } from "../../../package.json";
  import { ES_APP } from "../../lib/app/puente";
</script>

<dl class="datos">
  <div><dt>Versión</dt><dd class="num">{version}</dd></div>
  <div><dt>Funcionando como</dt><dd>{ES_APP ? "App de Android" : "Página web"}</dd></div>
  <div><dt>Tus datos</dt><dd>En este dispositivo y, si la conectas, en tu nube de Firebase.</dd></div>
</dl>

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
  .datos { display: grid; gap: var(--space-sm); margin: 0; }
  .datos div { display: grid; grid-template-columns: 10rem minmax(0, 1fr); gap: var(--space-md); }
  .datos dt { color: var(--color-ink-2); }
  .datos dd { margin: 0; }
  .lista { margin: 0; padding-left: var(--space-lg); display: grid; gap: var(--space-xs); max-width: 70ch; }
  @media (max-width: 40rem) { .datos div { grid-template-columns: minmax(0, 1fr); gap: var(--space-3xs); } }
</style>
