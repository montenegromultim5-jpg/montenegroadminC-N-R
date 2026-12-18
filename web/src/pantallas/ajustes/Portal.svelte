<script lang="ts">
  // Portal de clientes: el QR de notas y contratos, y lo que ve el cliente al escanearlo.
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { PAGINA_ESTATUS_DEFAULT, paginaEstatus, portal, servidorActual } from "../../lib/datos/portal.svelte";
  import { plural } from "../../lib/dominio/texto";

  const config = $derived(almacen.estado.config);
  const guardar = () => almacen.guardar();
  const conNube = $derived(Boolean(servidorActual()));
</script>

<p class="tenue">Cada nota y cada contrato imprime un código QR. Tu cliente lo escanea con la cámara de su teléfono y ve en qué va su trabajo: la etapa, lo que incluye y, si quieres, lo que lleva pagado. Se actualiza solo cuando cambias la etapa o registras un pago.</p>

{#if !conNube}
  <p class="aviso pequeno">Conecta la nube (Ajustes &gt; Nube) para usar el portal: lo que ve el cliente se guarda ahí.</p>
{/if}

<section class="seccion" aria-labelledby="t-qr">
  <h3 id="t-qr">Qué se muestra</h3>
  <label class="casilla"><input type="checkbox" checked={config.portalClientes !== false} onchange={(e) => { config.portalClientes = e.currentTarget.checked; guardar(); }} />Imprimir el QR en notas y contratos</label>
  <label class="casilla"><input type="checkbox" checked={config.portalSaldo !== false} onchange={(e) => { config.portalSaldo = e.currentTarget.checked; guardar(); }} />Mostrar al cliente lo que lleva pagado y lo que le falta</label>
  <p class="tenue pequeno">El cliente solo ve su primer nombre, la etapa y lo de su trabajo. Nunca ve tus otros clientes ni tus costos.</p>
  {#if conNube && config.portalClientes !== false}
    <p class="pequeno {portal.error ? 'error' : 'tenue'}">{portal.error ? `No se pudo publicar: ${portal.error}` : `${plural(portal.publicados, "trabajo publicado", "trabajos publicados")} (los que ya tienen QR).`}</p>
  {/if}
</section>

<section class="seccion" aria-labelledby="t-pagina">
  <h3 id="t-pagina">Página de estatus</h3>
  <div class="campo">
    <label for="po-pagina">Dirección de la página</label>
    <input id="po-pagina" class="entrada" type="url" placeholder={PAGINA_ESTATUS_DEFAULT} bind:value={config.paginaEstatus} oninput={guardar} spellcheck="false" autocapitalize="off" />
    <span class="ayuda">Déjala vacía para usar la de siempre. Ahora: {paginaEstatus(config)}</span>
  </div>
  <p class="tenue pequeno">La página está en la carpeta <code>estatus/</code> de tu publicación en GitHub Pages, junto al panel.</p>
</section>

<style>
  h3 { font-size: var(--text-md); }
  .aviso { color: var(--color-warn); background: var(--color-warn-weak); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-control); }
  .error { color: var(--color-error); }
  .ayuda { overflow-wrap: anywhere; }
</style>
