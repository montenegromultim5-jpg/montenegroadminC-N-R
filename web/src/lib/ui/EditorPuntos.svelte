<script lang="ts">
  // Lista de "lo que incluye": cada punto es de foto o de video (se imprime en dos columnas).
  import { puntosSugeridos, type Punto } from "../dominio/puntos";
  import { IcoAgregar, IcoBorrar } from "./iconos";

  interface Props {
    puntos: Punto[];
    /** Prefijo para los id de los campos (debe ser único en la pantalla) */
    prefijo: string;
    horas?: number | string;
    /** Si se da, aparece "Cargar de un .txt" y recibe el texto del archivo */
    alCargarTxt?: (texto: string, nombreArchivo: string) => void;
  }
  let { puntos = $bindable(), prefijo, horas = 6, alCargarTxt }: Props = $props();
  let archivo: HTMLInputElement | undefined = $state();

  async function alElegir(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (f && alCargarTxt) alCargarTxt((await f.text()).replace(/^\uFEFF/, "").trim(), f.name);
  }

  function agregar() {
    puntos = [...puntos, { cat: "FOTO", texto: "" }];
    const i = puntos.length - 1;
    requestAnimationFrame(() => document.getElementById(`${prefijo}-${i}`)?.focus());
  }
</script>

{#if puntos.length}
  <ol class="puntos">
    {#each puntos as p, i (i)}
      <li class="punto">
        <div class="segmentado" role="group" aria-label="Tipo del punto {i + 1}">
          <button type="button" class="tono-turquesa" aria-pressed={p.cat === "FOTO"} onclick={() => (p.cat = "FOTO")}>Foto</button>
          <button type="button" class="tono-violeta" aria-pressed={p.cat === "VIDEO"} onclick={() => (p.cat = "VIDEO")}>Video</button>
        </div>
        <label class="sr" for="{prefijo}-{i}">Punto {i + 1}</label>
        <input id="{prefijo}-{i}" class="entrada" bind:value={p.texto} placeholder="100 fotografías impresas 4x6" />
        <button type="button" class="btn btn-icono btn-texto" aria-label="Quitar el punto {i + 1}" onclick={() => (puntos = puntos.filter((_, k) => k !== i))}><IcoBorrar /></button>
      </li>
    {/each}
  </ol>
{/if}
<div class="acciones">
  <button type="button" class="btn btn-secundario btn-chico" onclick={agregar}><IcoAgregar aria-hidden="true" />Agregar punto</button>
  {#if puntos.length === 0}
    <button type="button" class="btn btn-texto btn-chico" onclick={() => (puntos = puntosSugeridos(horas || 6))}>Usar puntos sugeridos</button>
  {/if}
  {#if alCargarTxt}
    <button type="button" class="btn btn-texto btn-chico" onclick={() => archivo?.click()}>Cargar de un .txt</button>
    <input type="file" accept=".txt,text/plain" hidden bind:this={archivo} onchange={alElegir} />
  {/if}
</div>

<style>
  .puntos { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .punto { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-xs); align-items: center; }
  .punto .segmentado { justify-self: start; }
  @media (max-width: 40rem) {
    .punto { grid-template-columns: minmax(0, 1fr) auto; }
    .punto input { grid-column: 1 / -1; grid-row: 2; }
  }
</style>
