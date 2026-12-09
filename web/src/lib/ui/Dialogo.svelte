<script lang="ts">
  // Ventana nativa <dialog>: atrapa el foco, se cierra con Escape y con el fondo.
  import type { Snippet } from "svelte";
  import { IcoCerrar } from "./iconos";

  interface Props {
    abierto: boolean;
    titulo: string;
    ancho?: boolean;
    alCerrar: () => void;
    children: Snippet;
    pie?: Snippet;
  }
  let { abierto, titulo, ancho = false, alCerrar, children, pie }: Props = $props();
  let el: HTMLDialogElement | undefined = $state();
  const idTitulo = "dlg-" + Math.random().toString(36).slice(2, 8);

  $effect(() => {
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    else if (!abierto && el.open) el.close();
  });
</script>

<dialog
  bind:this={el}
  class="dialogo"
  class:ancho
  aria-labelledby={idTitulo}
  data-dialogo-abierto={abierto ? "si" : undefined}
  onclose={() => abierto && alCerrar()}
  onclick={(e) => e.target === el && alCerrar()}
>
  {#if abierto}
    <header class="dialogo-cabeza">
      <h2 id={idTitulo}>{titulo}</h2>
      <button type="button" class="btn btn-icono btn-texto" aria-label="Cerrar" onclick={alCerrar}><IcoCerrar /></button>
    </header>
    <div class="dialogo-cuerpo">
      {@render children()}
    </div>
    {#if pie}
      <footer class="dialogo-pie">{@render pie()}</footer>
    {/if}
  {/if}
</dialog>
