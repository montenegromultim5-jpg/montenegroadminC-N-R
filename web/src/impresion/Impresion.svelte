<script lang="ts">
  // Área de impresión: fuera de pantalla mientras se usa la app; al imprimir es lo único que sale.
  import { almacen } from "../lib/datos/almacen.svelte";
  import ContratoDoc from "./ContratoDoc.svelte";
  import NotaDoc from "./NotaDoc.svelte";
  import { impresora } from "./imprimir.svelte";

  const doc = $derived(impresora.actual);
</script>

<div class="area" class:angosta={doc?.tipo === "nota" && doc.papel === "4x6"} aria-hidden="true">
  {#if doc?.tipo === "contrato"}
    <ContratoDoc evento={doc.evento} vista={doc.vista} config={almacen.estado.config} paquetes={almacen.estado.paquetes} inventario={almacen.estado.inventario} />
  {:else if doc?.tipo === "nota"}
    <NotaDoc nota={doc.nota} copias={doc.copias} papel={doc.papel} config={almacen.estado.config} />
  {/if}
</div>

<style>
  /* Ancho útil de la hoja: carta con márgenes de 8 mm, o papel de 4x6 pulgadas sin márgenes */
  .area { width: 199.9mm; }
  .area.angosta { width: 101.6mm; }
</style>
