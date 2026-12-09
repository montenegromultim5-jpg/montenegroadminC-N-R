<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { contrato, marcarImpreso } from "../../lib/datos/acciones";
  import ContratoDoc from "../../impresion/ContratoDoc.svelte";
  import { descargarPdf, imprimir, type VistaContrato } from "../../impresion/imprimir.svelte";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import { IcoAtras, IcoDescargar, IcoImprimir } from "../../lib/ui/iconos";

  let { id }: { id: string } = $props();
  const ev = $derived.by(() => {
    void almacen.version;
    return contrato(id);
  });
  let vista = $state<VistaContrato>("ambos");
  let generando = $state(false);
  let ancho = $state(800);
  const escala = $derived(Math.min(1, ancho / 820));

  async function alImprimir() {
    if (!ev) return;
    marcarImpreso(ev.id, true);
    await imprimir({ tipo: "contrato", evento: $state.snapshot(ev), vista }, `Contrato ${ev.cliente}`);
  }

  async function alDescargar() {
    if (!ev) return;
    generando = true;
    try {
      const nombre = `Contrato_${ev.cliente.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_-]+/g, "_")}_${ev.fecha}.pdf`;
      await descargarPdf({ tipo: "contrato", evento: $state.snapshot(ev), vista }, nombre);
    } catch (e) {
      avisos.error((e as Error).message);
    } finally {
      generando = false;
    }
  }
</script>

{#if !ev}
  <div class="vacio"><strong>Este contrato ya no existe.</strong><a class="btn btn-secundario" href="#/contratos">Ver contratos</a></div>
{:else}
  <a class="volver btn btn-texto" href="#/contratos/{ev.id}"><IcoAtras aria-hidden="true" />{ev.cliente}</a>
  <header class="cabeza">
    <h1>Contrato de {ev.cliente}</h1>
    <div class="acciones">
      <button type="button" class="btn btn-secundario" onclick={alDescargar} disabled={generando} aria-busy={generando}>
        <IcoDescargar aria-hidden="true" />{generando ? "Generando PDF…" : "Descargar PDF"}
      </button>
      <button type="button" class="btn btn-primario" onclick={alImprimir}><IcoImprimir aria-hidden="true" />Imprimir</button>
    </div>
  </header>
  <div class="segmentado" role="group" aria-label="Qué hojas ver">
    <button type="button" aria-pressed={vista === "ambos"} onclick={() => (vista = "ambos")}>Las dos hojas</button>
    <button type="button" aria-pressed={vista === "c1"} onclick={() => (vista = "c1")}>Contrato principal</button>
    <button type="button" aria-pressed={vista === "c2"} onclick={() => (vista = "c2")}>Términos y condiciones</button>
  </div>
  {#if ev.impreso === false && !ev.esEventoSinContrato}
    <p class="tenue pequeno aviso">Este contrato tiene cambios sin imprimir. Al imprimirlo se marca como impreso.</p>
  {/if}
  <div class="mesa" bind:clientWidth={ancho}>
    <div class="hoja" style:zoom={escala}>
      <ContratoDoc evento={ev} {vista} config={almacen.estado.config} paquetes={almacen.estado.paquetes} inventario={almacen.estado.inventario} />
    </div>
  </div>
{/if}

<style>
  .volver { margin-left: calc(-1 * var(--space-sm)); margin-bottom: var(--space-xs); }
  .cabeza { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-md); margin-bottom: var(--space-md); }
  .aviso { margin-top: var(--space-sm); }
  .mesa { margin-top: var(--space-md); padding: var(--space-md); background: var(--color-paper-3); border-radius: var(--radius-card); overflow-x: auto; }
  .hoja { width: 199.9mm; margin: 0 auto; padding: 8mm; background: var(--print-paper); box-shadow: 0 0 0 1px var(--color-rule); }
  @media (max-width: 40rem) {
    .mesa { padding: var(--space-xs); margin-inline: calc(-1 * var(--space-xs)); }
    .cabeza .acciones { width: 100%; }
    .cabeza .acciones .btn { flex: 1 1 auto; }
  }
</style>
