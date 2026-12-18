<script lang="ts">
  import { almacen, tocar } from "../../lib/datos/almacen.svelte";
  import { num } from "../../lib/dominio/dinero";
  import { nuevoId, plural } from "../../lib/dominio/texto";
  import type { Equipo } from "../../lib/dominio/tipos";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import { IcoAgregar, IcoBorrar } from "../../lib/ui/iconos";

  const guardar = () => almacen.guardar();
  let nuevo = $state<{ nombre: string; total: number | undefined }>({ nombre: "", total: 1 });
  let intento = $state(false);

  function agregar() {
    intento = true;
    if (!nuevo.nombre.trim()) {
      document.getElementById("eq-nombre")?.focus();
      return;
    }
    almacen.estado.inventario.push(tocar({ id: nuevoId("eq"), nombre: nuevo.nombre.trim(), total: Math.max(1, Math.round(num(nuevo.total)) || 1) }));
    nuevo = { nombre: "", total: 1 };
    intento = false;
    guardar();
    document.getElementById("eq-nombre")?.focus();
  }

  function cambiar(eq: Equipo, campo: "nombre" | "total", valor: string) {
    if (campo === "total") eq.total = Math.max(1, Math.round(num(valor)) || 1);
    else if (valor.trim()) eq.nombre = valor.trim();
    tocar(eq);
    guardar();
  }

  function usos(id: string): number {
    const e = almacen.estado;
    return e.eventos.filter((ev) => num(ev.equipo?.[id]) > 0).length + e.rentas.filter((r) => num(r.equipo?.[id]) > 0).length;
  }

  function borrar(eq: Equipo) {
    const lista = almacen.estado.inventario;
    const i = lista.indexOf(eq);
    if (i < 0) return;
    const [q] = lista.splice(i, 1);
    guardar();
    avisos.conDeshacer(`${q.nombre} quitado de tu equipo.`, () => {
      lista.splice(Math.min(i, lista.length), 0, q);
      guardar();
    });
  }
</script>

<p class="tenue">Al apartar equipo en un contrato o en una renta, la app revisa que te alcance ese día.</p>

<form class="nuevo" onsubmit={(e) => { e.preventDefault(); agregar(); }} novalidate>
  <div class="campo">
    <label for="eq-nombre">Equipo</label>
    <input id="eq-nombre" class="entrada" bind:value={nuevo.nombre} placeholder="Estabilizador, lámpara, tripié…" aria-invalid={intento && !nuevo.nombre.trim()} />
    <span class="error-campo">{intento && !nuevo.nombre.trim() ? "Escribe el nombre del equipo." : ""}</span>
  </div>
  <div class="campo">
    <label for="eq-total">Cuántos tienes</label>
    <input id="eq-total" class="entrada num" type="number" inputmode="numeric" min="1" bind:value={nuevo.total} />
    <span class="ayuda"></span>
  </div>
  <button type="submit" class="btn btn-primario"><IcoAgregar aria-hidden="true" />Agregar</button>
</form>

{#if almacen.estado.inventario.length === 0}
  <div class="vacio"><strong>No hay equipo registrado.</strong><span>Agrega tus cámaras, dron y accesorios para poder rentarlos.</span></div>
{:else}
  <ul class="lista">
    {#each almacen.estado.inventario as eq (eq.id)}
      {@const n = usos(eq.id)}
      <li>
        <div class="campo">
          <label class="sr" for="eq-n-{eq.id}">Nombre</label>
          <input id="eq-n-{eq.id}" class="entrada entrada-chica" value={eq.nombre} onchange={(e) => cambiar(eq, "nombre", e.currentTarget.value)} />
          <span class="ayuda">{n ? `Apartado en ${plural(n, "contrato o renta", "contratos y rentas")}` : "Sin apartar"}</span>
        </div>
        <div class="campo">
          <label class="sr" for="eq-t-{eq.id}">Cuántos {eq.nombre} tienes</label>
          <input id="eq-t-{eq.id}" class="entrada entrada-chica num" type="number" inputmode="numeric" min="1" value={eq.total} onchange={(e) => cambiar(eq, "total", e.currentTarget.value)} />
          <span class="ayuda">piezas</span>
        </div>
        <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Quitar {eq.nombre}" onclick={() => borrar(eq)}><IcoBorrar /></button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .nuevo { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto; gap: var(--space-sm); align-items: center; }
  .lista { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .lista li { display: grid; grid-template-columns: minmax(0, 1fr) 6rem auto; gap: var(--space-xs); align-items: start; padding: var(--space-xs) 0 0; border-bottom: 1px solid var(--color-rule); }
  .lista li > .btn { margin-top: var(--space-3xs); }
  @media (max-width: 40rem) {
    .nuevo { grid-template-columns: minmax(0, 1fr) 7rem; }
    .nuevo .campo:first-child { grid-column: 1 / -1; }
    .nuevo .btn { grid-column: 1 / -1; justify-self: start; }
  }
</style>
