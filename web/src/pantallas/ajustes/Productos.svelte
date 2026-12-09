<script lang="ts">
  import { almacen, tocar } from "../../lib/datos/almacen.svelte";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { PRODUCTOS_REMISION_DEFAULT } from "../../lib/dominio/predeterminados";
  import { nuevoId } from "../../lib/dominio/texto";
  import type { ProductoNota } from "../../lib/dominio/tipos";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import { IcoAgregar, IcoBorrar } from "../../lib/ui/iconos";

  const guardar = () => almacen.guardar();
  let nuevo = $state<{ nombre: string; precio: number | undefined }>({ nombre: "", precio: undefined });
  let intento = $state(false);

  function agregar() {
    intento = true;
    if (!nuevo.nombre.trim()) {
      document.getElementById("pr-nombre")?.focus();
      return;
    }
    almacen.estado.productosRemision.push(tocar({ id: nuevoId("pr"), nombre: nuevo.nombre.trim(), precio: Math.max(0, num(nuevo.precio)) }));
    nuevo = { nombre: "", precio: undefined };
    intento = false;
    guardar();
    document.getElementById("pr-nombre")?.focus();
  }

  function cambiar(p: ProductoNota, campo: "nombre" | "precio", valor: string) {
    if (campo === "precio") p.precio = Math.max(0, num(valor));
    else if (valor.trim()) p.nombre = valor.trim();
    tocar(p);
    guardar();
  }

  function mover(i: number, delta: -1 | 1) {
    const lista = almacen.estado.productosRemision;
    const j = i + delta;
    if (j < 0 || j >= lista.length) return;
    const [p] = lista.splice(i, 1);
    lista.splice(j, 0, p);
    guardar();
    requestAnimationFrame(() => document.getElementById(`pr-${delta < 0 ? "sube" : "baja"}-${p.id}`)?.focus());
  }

  function borrar(p: ProductoNota) {
    const lista = almacen.estado.productosRemision;
    const i = lista.indexOf(p);
    if (i < 0) return;
    const [q] = lista.splice(i, 1);
    guardar();
    avisos.conDeshacer(`${q.nombre} quitado.`, () => {
      lista.splice(Math.min(i, lista.length), 0, q);
      guardar();
    });
  }

  function restaurar() {
    const antes = $state.snapshot(almacen.estado.productosRemision) as ProductoNota[];
    almacen.estado.productosRemision = JSON.parse(JSON.stringify(PRODUCTOS_REMISION_DEFAULT));
    guardar();
    avisos.conDeshacer("Se restauraron los productos de fábrica.", () => {
      almacen.estado.productosRemision = antes;
      guardar();
    });
  }
</script>

<p class="tenue">Aparecen como botones al hacer una nota: un toque y quedan en la lista. El orden de aquí es el de los botones.</p>

<form class="nuevo" onsubmit={(e) => { e.preventDefault(); agregar(); }} novalidate>
  <div class="campo">
    <label for="pr-nombre">Producto</label>
    <input id="pr-nombre" class="entrada" bind:value={nuevo.nombre} placeholder="Fotografía 5x7" aria-invalid={intento && !nuevo.nombre.trim()} />
    <span class="error-campo">{intento && !nuevo.nombre.trim() ? "Escribe el nombre." : ""}</span>
  </div>
  <div class="campo">
    <label for="pr-precio">Precio ($)</label>
    <input id="pr-precio" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={nuevo.precio} />
    <span class="ayuda"></span>
  </div>
  <button type="submit" class="btn btn-primario"><IcoAgregar aria-hidden="true" />Agregar</button>
</form>

<ul class="lista">
  {#each almacen.estado.productosRemision as p, i (p.id)}
    <li>
      <label class="sr" for="pr-n-{p.id}">Nombre</label>
      <input id="pr-n-{p.id}" class="entrada entrada-chica nombre" value={p.nombre} onchange={(e) => cambiar(p, "nombre", e.currentTarget.value)} />
      <label class="sr" for="pr-p-{p.id}">Precio de {p.nombre}</label>
      <input id="pr-p-{p.id}" class="entrada entrada-chica num precio" type="number" inputmode="decimal" min="0" step="any" value={p.precio} onchange={(e) => cambiar(p, "precio", e.currentTarget.value)} />
      <span class="orden">
        <button type="button" id="pr-sube-{p.id}" class="btn btn-texto btn-chico" disabled={i === 0} onclick={() => mover(i, -1)} aria-label="Subir {p.nombre}">Subir</button>
        <button type="button" id="pr-baja-{p.id}" class="btn btn-texto btn-chico" disabled={i === almacen.estado.productosRemision.length - 1} onclick={() => mover(i, 1)} aria-label="Bajar {p.nombre}">Bajar</button>
      </span>
      <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Quitar {p.nombre}" onclick={() => borrar(p)}><IcoBorrar /></button>
    </li>
  {/each}
</ul>
<p class="tenue pequeno">Precio total de la lista: {dinero(almacen.estado.productosRemision.reduce((s, p) => s + num(p.precio), 0))}, en {almacen.estado.productosRemision.length} productos.</p>
<button type="button" class="btn btn-secundario restaurar" onclick={restaurar}>Restaurar productos de fábrica</button>

<style>
  .nuevo { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto; gap: var(--space-sm); align-items: center; }
  .lista { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .lista li { display: grid; grid-template-columns: minmax(0, 1fr) 7rem auto auto; gap: var(--space-xs); align-items: center; padding: var(--space-2xs) 0; border-bottom: 1px solid var(--color-rule); }
  .precio { text-align: right; }
  .orden { display: flex; }
  .restaurar { justify-self: start; }
  @media (max-width: 40rem) {
    .nuevo { grid-template-columns: minmax(0, 1fr) 7rem; }
    .nuevo .campo:first-child { grid-column: 1 / -1; }
    .nuevo .btn { grid-column: 1 / -1; justify-self: start; }
    .lista li { grid-template-columns: minmax(0, 1fr) 6.5rem auto; padding: var(--space-xs) 0; }
    .lista li .nombre { grid-column: 1 / -1; }
    .lista li .precio { grid-column: 2; grid-row: 2; }
    .orden { grid-column: 1; grid-row: 2; }
    .lista li > .btn-icono { grid-column: 3; grid-row: 2; }
  }
</style>
