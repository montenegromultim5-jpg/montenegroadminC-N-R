<script lang="ts">
  import { untrack } from "svelte";
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { eliminarNota, folioSugerido, guardarNota, nota as buscarNota } from "../../lib/datos/acciones";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { fechaLocalISO } from "../../lib/dominio/fechas";
  import { ESTADOS_NOTA, itemsDesdeRenta, mayoreo4x6, totalesNota } from "../../lib/dominio/notas";
  import type { ItemNota, Nota } from "../../lib/dominio/tipos";
  import { ir } from "../../lib/ruta.svelte";
  import NotaDoc from "../../impresion/NotaDoc.svelte";
  import { descargarPdf, imprimir } from "../../impresion/imprimir.svelte";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import PortalCliente from "../../lib/ui/PortalCliente.svelte";
  import { IcoAgregar, IcoAtras, IcoBorrar, IcoCobrado, IcoDescargar, IcoImprimir, IcoPersonas, IcoPrioridad, IcoProductos } from "../../lib/ui/iconos";

  let { id, rentaId = "" }: { id: string; rentaId?: string } = $props();

  // La pantalla se vuelve a crear al cambiar de nota ({#key} en Notas.svelte): basta el valor inicial
  const inicial = untrack(() => ({ id, rentaId }));
  const original = inicial.id ? buscarNota(inicial.id) : undefined;
  const renta = inicial.rentaId ? almacen.estado.rentas.find((r) => r.id === inicial.rentaId) : undefined;
  const notaDeRenta = renta ? almacen.estado.notasGuardadas.find((n) => n.rentaId === renta.id) : undefined;
  const base = original || notaDeRenta;

  function nuevaDesdeBorrador(): Nota {
    const items: ItemNota[] = renta ? itemsDesdeRenta(renta, almacen.estado.inventario) : JSON.parse(JSON.stringify(almacen.estado.remisionItems || []));
    return {
      id: "", rentaId: renta?.id || "", folio: folioSugerido(), fecha: renta?.fecha || fechaLocalISO(),
      cliente: renta?.cliente || "", telefono: renta?.telefono || "", direccion: renta ? "Renta de equipo" : "",
      items, subtotal: 0, descuento: 0, motivoDescuento: "", total: 0, anticipo: 0, saldo: 0, notas: renta?.notas || "", estado: "pendiente", prioridad: "normal",
    };
  }

  let n = $state<Nota>(base ? JSON.parse(JSON.stringify(base)) : nuevaDesdeBorrador());
  const esNueva = !base;
  let copias = $state<1 | 2>(2);
  let papel = $state<"4x6" | "letter">(almacen.estado.config.papelImpresoraNota === "letter" ? "letter" : "4x6");
  let generando = $state(false);

  const t = $derived(totalesNota(n.items, n.descuento, n.anticipo));
  // El código del QR vive en la nota guardada (se crea al imprimir o compartir)
  const guardada = $derived.by(() => {
    void almacen.version;
    return n.id ? buscarNota(n.id) : undefined;
  });
  const codigo = $derived(n.codigoCliente || guardada?.codigoCliente);
  const vistaNota = $derived(codigo && !n.codigoCliente ? { ...n, codigoCliente: codigo } : n);

  // El borrador de la nota nueva se guarda (como antes) para no perderlo si se cierra la app
  $effect(() => {
    const items = JSON.parse(JSON.stringify(n.items));
    if (!esNueva || renta) return;
    untrack(() => {
      almacen.estado.remisionItems = items;
      almacen.guardar();
    });
  });

  function agregarProducto(nombre: string, precio: number) {
    const ya = n.items.find((it) => it.desc === nombre && num(it.precio) === num(precio));
    if (ya) ya.cant = num(ya.cant) + 1;
    else n.items.push({ cant: 1, desc: nombre, precio: num(precio) });
  }

  function aplicarMayoreo(modo: "directo" | "descuento") {
    const r = mayoreo4x6(n.items, modo);
    n.descuento = r.descuento;
    n.motivoDescuento = r.motivo;
  }

  function descuentoPorcentaje(p: number) {
    n.descuento = Math.round(t.subtotal * (p / 100));
    if (!n.motivoDescuento) n.motivoDescuento = `Descuento ${p}%`;
  }

  function validar(): boolean {
    if (n.items.length === 0 || n.items.every((it) => !it.desc.trim())) {
      avisos.error("Agrega al menos un producto a la nota.");
      return false;
    }
    return true;
  }

  function guardar(): Nota | null {
    if (!validar()) return null;
    almacen.estado.config.papelImpresoraNota = papel;
    const guardada = guardarNota($state.snapshot(n) as Nota);
    if (esNueva && !renta) almacen.estado.remisionItems = [];
    almacen.guardar();
    return guardada;
  }

  function alGuardar() {
    const g = guardar();
    if (g) ir(`/notas/${g.id}`, undefined, true);
  }

  async function alImprimir() {
    const g = guardar();
    if (!g) return;
    ir(`/notas/${g.id}`, undefined, true);
    await imprimir({ tipo: "nota", nota: $state.snapshot(g) as Nota, copias, papel }, `Nota ${g.folio}`);
  }

  async function alDescargar() {
    const g = guardar();
    if (!g) return;
    generando = true;
    try {
      await descargarPdf({ tipo: "nota", nota: $state.snapshot(g) as Nota, copias: 1, papel: "4x6" }, `Nota_${g.folio}_${g.cliente.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_-]+/g, "_")}.pdf`);
      ir(`/notas/${g.id}`, undefined, true);
    } catch (e) {
      avisos.error((e as Error).message);
    } finally {
      generando = false;
    }
  }

  function borrar() {
    if (!original) return;
    eliminarNota(original.id);
    ir("/notas");
  }
</script>

<a class="volver btn btn-texto" href="#/notas"><IcoAtras aria-hidden="true" />Notas</a>
<header class="cabeza">
  <h1>{esNueva ? "Nueva nota" : `Nota ${n.folio}`}</h1>
  {#if !esNueva}<a class="btn btn-secundario" href="#/notas/nueva">Nota en blanco</a>{/if}
</header>
{#if renta}<p class="tenue pequeno">Hecha a partir de la renta de {renta.cliente} ({renta.fecha}).{notaDeRenta ? " Ya tenía nota: se actualiza la misma." : ""}</p>{/if}

<div class="columnas">
  <div class="formulario">
    <section aria-labelledby="t-datos" class="bloque tarjeta">
    <h2 id="t-datos" class="con-icono"><span class="insignia chica tono-turquesa" aria-hidden="true"><IcoPersonas /></span>Cliente y folio</h2>
    <div class="rejilla">
      <div class="campo"><label for="no-cliente">Cliente</label><input id="no-cliente" class="entrada" bind:value={n.cliente} placeholder="Mostrador" autocomplete="name" /></div>
      <div class="campo"><label for="no-tel">Teléfono</label><input id="no-tel" class="entrada" type="tel" inputmode="tel" bind:value={n.telefono} /></div>
      <div class="campo"><label for="no-dir">Evento o detalle</label><input id="no-dir" class="entrada" bind:value={n.direccion} placeholder="Fotos impresas, ampliación…" /></div>
      <div class="campo"><label for="no-fecha">Fecha</label><input id="no-fecha" class="entrada" type="date" bind:value={n.fecha} /></div>
      <div class="campo">
        <label for="no-folio">Folio</label>
        <input id="no-folio" class="entrada num" inputmode="numeric" bind:value={n.folio} />
        <span class="ayuda">{esNueva ? "Al guardar, el siguiente folio avanza solo." : ""}</span>
      </div>
      <div class="campo">
        <label for="no-estado">Estado</label>
        <select id="no-estado" class="entrada" bind:value={n.estado}>{#each ESTADOS_NOTA as s (s.id)}<option value={s.id}>{s.nombre}</option>{/each}</select>
        <span class="ayuda"></span>
      </div>
    </div>
    </section>

    <section aria-labelledby="t-productos" class="bloque tarjeta">
      <h2 id="t-productos" class="con-icono"><span class="insignia chica tono-naranja" aria-hidden="true"><IcoProductos /></span>Productos</h2>
      <div class="frecuentes" role="group" aria-label="Lo que más vendes">
        {#each almacen.estado.productosRemision as p (p.id)}
          <button type="button" class="btn btn-suave btn-chico producto" onclick={() => agregarProducto(p.nombre, p.precio)}><IcoAgregar aria-hidden="true" />{p.nombre} <span class="num precio-chip">{dinero(p.precio)}</span></button>
        {/each}
      </div>
      {#if n.items.length}
        <table class="tabla tabla-items">
          <thead><tr><th>Cant.</th><th>Concepto</th><th class="num">Precio</th><th class="num">Importe</th><th><span class="sr">Quitar</span></th></tr></thead>
          <tbody>
            {#each n.items as it, i (i)}
              <tr>
                <td><label class="sr" for="it-c-{i}">Cantidad</label><input id="it-c-{i}" class="entrada entrada-chica num cant" type="number" inputmode="numeric" min="0" bind:value={it.cant} /></td>
                <td><label class="sr" for="it-d-{i}">Concepto</label><input id="it-d-{i}" class="entrada entrada-chica" bind:value={it.desc} /></td>
                <td class="num"><label class="sr" for="it-p-{i}">Precio unitario</label><input id="it-p-{i}" class="entrada entrada-chica num precio" type="number" inputmode="decimal" min="0" step="any" bind:value={it.precio} /></td>
                <td class="num importe">{dinero((num(it.cant) || 1) * num(it.precio))}</td>
                <td><button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Quitar {it.desc}" onclick={() => n.items.splice(i, 1)}><IcoBorrar /></button></td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p class="tenue pequeno">Toca un producto de arriba o agrega un renglón.</p>
      {/if}
      <button type="button" class="btn btn-texto btn-chico agregar" onclick={() => n.items.push({ cant: 1, desc: "", precio: 0 })}><IcoAgregar aria-hidden="true" />Agregar renglón</button>
    </section>

    <section aria-labelledby="t-cobro" class="bloque tarjeta">
      <h2 id="t-cobro" class="con-icono"><span class="insignia chica tono-verde" aria-hidden="true"><IcoCobrado /></span>Cobro</h2>
      <div class="rejilla">
        <div class="campo"><label for="no-desc">Descuento ($)</label><input id="no-desc" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={n.descuento} /></div>
        <div class="campo"><label for="no-mot">Motivo del descuento</label><input id="no-mot" class="entrada" bind:value={n.motivoDescuento} /></div>
        <div class="campo"><label for="no-ant">A cuenta ($)</label><input id="no-ant" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={n.anticipo} /></div>
      </div>
      <div class="acciones">
        <button type="button" class="btn btn-secundario btn-chico" onclick={() => descuentoPorcentaje(10)}>10% de descuento</button>
        <button type="button" class="btn btn-secundario btn-chico" onclick={() => aplicarMayoreo("descuento")}>Mayoreo 4x6 a $8</button>
        <button type="button" class="btn btn-secundario btn-chico" onclick={() => aplicarMayoreo("directo")}>Precio de mayoreo directo</button>
        {#if num(n.descuento) > 0}<button type="button" class="btn btn-texto btn-chico" onclick={() => { n.descuento = 0; n.motivoDescuento = ""; }}>Quitar descuento</button>{/if}
      </div>
      <dl class="totales">
        <div><dt>Subtotal</dt><dd class="num">{dinero(t.subtotal)}</dd></div>
        {#if t.descuento > 0}<div><dt>Descuento</dt><dd class="num">-{dinero(t.descuento)}</dd></div>{/if}
        <div><dt>Total</dt><dd class="num">{dinero(t.total)}</dd></div>
        <div class="resta"><dt>Resta</dt><dd class="num" class:debe={t.saldo > 0} class:pagado-ok={t.saldo <= 0}>{dinero(t.saldo)}</dd></div>
      </dl>
      {#if t.saldo > 0 && num(n.anticipo) < t.total}
        <button type="button" class="btn btn-suave btn-chico tono-verde pago-todo" onclick={() => (n.anticipo = t.total)}>Pagó todo</button>
      {/if}
      <div class="campo"><label for="no-notas">Nota para el cliente</label><input id="no-notas" class="entrada" bind:value={n.notas} placeholder="Gracias por su preferencia" /></div>
      <label class="casilla"><input type="checkbox" checked={n.prioridad === "alta"} onchange={(e) => (n.prioridad = (e.currentTarget as HTMLInputElement).checked ? "alta" : "normal")} /><IcoPrioridad aria-hidden="true" />Prioridad alta</label>
    </section>
  </div>

  <aside class="vista">
    <h2>Vista previa (10 x 15 cm)</h2>
    <div class="opciones">
      <div class="segmentado" role="group" aria-label="Copias">
        <button type="button" aria-pressed={copias === 2} onclick={() => (copias = 2)}>Original y copia</button>
        <button type="button" aria-pressed={copias === 1} onclick={() => (copias = 1)}>Solo original</button>
      </div>
      <div class="segmentado" role="group" aria-label="Papel de la impresora">
        <button type="button" aria-pressed={papel === "4x6"} onclick={() => (papel = "4x6")}>Papel 4x6</button>
        <button type="button" aria-pressed={papel === "letter"} onclick={() => (papel = "letter")}>Hoja carta</button>
      </div>
    </div>
    <div class="mesa">
      <div class="escala">
        <NotaDoc nota={vistaNota} config={almacen.estado.config} copias={1} />
      </div>
    </div>
    <div class="acciones finales">
      <button type="button" class="btn btn-primario" onclick={alImprimir}><IcoImprimir aria-hidden="true" />Guardar e imprimir</button>
      <button type="button" class="btn btn-secundario" onclick={alGuardar}>Guardar</button>
      <button type="button" class="btn btn-texto" onclick={alDescargar} disabled={generando} aria-busy={generando}><IcoDescargar aria-hidden="true" />{generando ? "Generando…" : "PDF"}</button>
    </div>
    {#if guardada}<PortalCliente tipo="nota" id={guardada.id} {codigo} cliente={n.cliente} telefono={n.telefono} folio={n.folio} />{/if}
    {#if original}<button type="button" class="btn btn-peligro btn-chico borrar" onclick={borrar}><IcoBorrar aria-hidden="true" />Borrar nota</button>{/if}
  </aside>
</div>

<style>
  .volver { margin-left: calc(-1 * var(--space-sm)); margin-bottom: var(--space-xs); }
  .cabeza { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-md); margin-bottom: var(--space-md); }
  .columnas { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: var(--space-xl); align-items: start; margin-top: var(--space-md); }
  .formulario { display: grid; gap: var(--space-md); }
  .bloque { display: grid; gap: var(--space-sm); padding: var(--space-lg); }
  .con-icono { display: flex; align-items: center; gap: var(--space-xs); }
  .producto { font-weight: 600; }
  .precio-chip { font-weight: 800; }
  .pago-todo { justify-self: start; }
  .frecuentes { display: flex; flex-wrap: wrap; gap: var(--space-2xs); }
  .tabla-items td { vertical-align: middle; padding: var(--space-2xs) var(--space-xs); }
  .cant { width: 4.5rem; }
  .precio { width: 6.5rem; text-align: right; }
  .importe { white-space: nowrap; font-weight: 600; }
  .agregar { justify-self: start; }
  .totales { display: grid; gap: var(--space-2xs); margin: 0; max-width: 20rem; }
  .totales div { display: flex; justify-content: space-between; gap: var(--space-md); }
  .totales dt { color: var(--color-ink-2); }
  .totales dd { margin: 0; font-weight: 600; }
  .resta { font-size: var(--text-lg); }
  .resta dt { color: var(--color-ink); font-weight: 700; }
  .resta dd { font-weight: 800; }
  .vista { position: sticky; top: var(--space-lg); display: grid; gap: var(--space-sm); }
  .opciones { display: grid; gap: var(--space-xs); }
  .mesa { padding: var(--space-md); background: var(--color-paper-3); border-radius: var(--radius-card); display: grid; justify-items: center; overflow: hidden; }
  .escala { zoom: 0.92; }
  .finales .btn-primario { flex: 1 1 auto; }
  .borrar { justify-self: start; }
  @media (max-width: 60rem) {
    .columnas { grid-template-columns: minmax(0, 1fr); }
    .vista { position: static; }
  }
  @media (max-width: 40rem) {
    .bloque { padding: var(--space-md); margin-inline: calc(-1 * var(--space-2xs)); }
    .escala { zoom: 0.8; }
    .tabla-items thead { display: none; }
    .tabla-items tr { display: grid; grid-template-columns: 4rem minmax(0, 1fr) auto; gap: var(--space-2xs); padding: var(--space-xs) 0; border-bottom: 1px solid var(--color-rule); }
    .tabla-items td { display: block; padding: 0; border: 0; }
    .tabla-items td:nth-child(2) { grid-column: 2 / -1; }
    .tabla-items td:nth-child(3) { grid-column: 1 / span 2; }
    .tabla-items td:nth-child(4) { grid-row: 2; grid-column: 2; align-self: center; text-align: right; }
    .tabla-items td:nth-child(5) { grid-row: 2; grid-column: 3; }
    .tabla-items td:nth-child(3) .precio { width: 100%; text-align: left; }
  }
</style>
