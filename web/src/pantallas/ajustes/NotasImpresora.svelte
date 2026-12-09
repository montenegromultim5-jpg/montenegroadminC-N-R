<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { reiniciarFolio } from "../../lib/datos/acciones";
  import { num } from "../../lib/dominio/dinero";
  import { formatearFolio, siguienteFolio } from "../../lib/dominio/notas";
  import { plural } from "../../lib/dominio/texto";
  import Dialogo from "../../lib/ui/Dialogo.svelte";

  const siguiente = $derived(siguienteFolio(almacen.estado.config, almacen.estado.notasGuardadas));
  const papel = $derived(almacen.estado.config.papelImpresoraNota === "letter" ? "letter" : "4x6");
  let reiniciar = $state(false);
  let borrarNotas = $state(false);

  function cambiarFolio(valor: string) {
    const v = Math.max(1, Math.round(num(valor)) || 1);
    almacen.estado.config.siguienteFolio = v;
    almacen.guardar();
  }

  function cambiarPapel(p: "4x6" | "letter") {
    almacen.estado.config.papelImpresoraNota = p;
    almacen.guardar();
  }

  function confirmarReinicio() {
    reiniciarFolio(borrarNotas);
    reiniciar = false;
    borrarNotas = false;
  }
</script>

<section class="seccion" aria-labelledby="t-folio">
  <h3 id="t-folio">Folio</h3>
  <p class="tenue pequeno">Cada nota nueva toma este número y el contador avanza solo.</p>
  <div class="fila">
    <div class="campo">
      <label for="aj-folio">Siguiente folio</label>
      <input id="aj-folio" class="entrada num" type="number" inputmode="numeric" min="1" value={siguiente} onchange={(e) => cambiarFolio(e.currentTarget.value)} />
      <span class="ayuda">La próxima nota será la {formatearFolio(siguiente)}.</span>
    </div>
    <button type="button" class="btn btn-secundario" onclick={() => (reiniciar = true)}>Empezar de nuevo en 001</button>
  </div>
</section>

<section class="seccion" aria-labelledby="t-papel">
  <h3 id="t-papel">Papel de la impresora de notas</h3>
  <div class="segmentado" role="group" aria-label="Papel de la impresora">
    <button type="button" aria-pressed={papel === "4x6"} onclick={() => cambiarPapel("4x6")}>Papel 4x6 (10 x 15 cm)</button>
    <button type="button" aria-pressed={papel === "letter"} onclick={() => cambiarPapel("letter")}>Hoja carta</button>
  </div>
  <p class="tenue pequeno">{papel === "4x6" ? "Cada copia sale en su propia hoja de 10 x 15 cm, sin márgenes." : "El original y la copia salen lado a lado en una hoja carta, para recortar."}</p>
</section>

<Dialogo abierto={reiniciar} titulo="Empezar de nuevo en 001" alCerrar={() => (reiniciar = false)}>
  <p>La siguiente nota será la 001. Úsalo al empezar un talonario nuevo o después de hacer notas de prueba.</p>
  {#if almacen.estado.notasGuardadas.length}
    <label class="casilla"><input type="checkbox" bind:checked={borrarNotas} />Borrar también las {plural(almacen.estado.notasGuardadas.length, "nota guardada", "notas guardadas")}</label>
    {#if borrarNotas}<p class="peligro pequeno">Las notas borradas no se pueden recuperar. Descarga un respaldo antes si tienes dudas.</p>{/if}
  {/if}
  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={() => (reiniciar = false)}>Cancelar</button>
    <button type="button" class={borrarNotas ? "btn btn-peligro" : "btn btn-primario"} onclick={confirmarReinicio}>{borrarNotas ? "Borrar notas y empezar en 001" : "Empezar en 001"}</button>
  {/snippet}
</Dialogo>

<style>
  h3 { font-size: var(--text-md); }
  .fila { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: center; }
  .fila .campo { width: 12rem; }
  .peligro { color: var(--color-error); }
</style>
