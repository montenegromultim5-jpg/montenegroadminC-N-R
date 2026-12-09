<script lang="ts">
  import { nav } from "../../lib/ruta.svelte";
  import Lista from "./Lista.svelte";
  import Detalle from "./Detalle.svelte";
  import Editor from "./Editor.svelte";
  import Documento from "./Documento.svelte";

  const id = $derived(nav.actual.partes[1] ?? "");
  const sub = $derived(nav.actual.partes[2] ?? "");
</script>

{#if !id}
  <Lista />
{:else if id === "nuevo"}
  {#key nav.actual.query.fecha}
    <Editor id="" fecha={nav.actual.query.fecha} />
  {/key}
{:else if sub === "editar"}
  {#key id}<Editor {id} />{/key}
{:else if sub === "documento"}
  {#key id}<Documento {id} />{/key}
{:else}
  {#key id}<Detalle {id} />{/key}
{/if}
