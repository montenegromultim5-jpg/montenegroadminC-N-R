<script lang="ts">
  import type { Component, Snippet } from "svelte";

  // Encabezado de cada pantalla: cuadrito con el ícono de la sección, título, una línea de apoyo y las acciones
  let { Ico, titulo, sub, children }: { Ico: Component<any>; titulo: string; sub?: Snippet; children?: Snippet } = $props();
</script>

<header class="titulo-pantalla">
  <span class="insignia grande llena" aria-hidden="true"><Ico /></span>
  <div class="titulo-textos">
    <h1>{titulo}</h1>
    {#if sub}<p class="titulo-sub">{@render sub()}</p>{/if}
  </div>
  {#if children}<div class="acciones">{@render children()}</div>{/if}
</header>
