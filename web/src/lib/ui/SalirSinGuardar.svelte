<script lang="ts">
  // Pregunta antes de irse de una pantalla con cambios sin guardar (ver Protector en ruta.svelte.ts).
  import { guardarDesdePregunta, nav, salirSinGuardar, seguirEditando } from "../ruta.svelte";
  import Dialogo from "./Dialogo.svelte";

  const p = $derived(nav.protector);
</script>

<Dialogo abierto={nav.salida !== null && p !== null} titulo={p?.titulo || "¿Salir sin guardar?"} alCerrar={seguirEditando}>
  <p>{p?.texto || "Lo que escribiste se va a perder."}</p>
  {#snippet pie()}
    <button type="button" class="btn btn-peligro" onclick={salirSinGuardar}>Salir sin guardar</button>
    {#if p?.guardar}<button type="button" class="btn btn-secundario" onclick={guardarDesdePregunta}>Guardar</button>{/if}
    <button type="button" class="btn btn-primario" onclick={seguirEditando}>Seguir editando</button>
  {/snippet}
</Dialogo>
