<script lang="ts">
  import { untrack } from "svelte";
  import { almacen } from "../lib/datos/almacen.svelte";
  import { eliminarPerfil, eliminarRenta, guardarPerfil, guardarRenta } from "../lib/datos/acciones";
  import { disponibilidad, equipoTexto, faltantesDeEquipo } from "../lib/dominio/contratos";
  import { dinero, num } from "../lib/dominio/dinero";
  import { calendarDeRenta } from "../lib/dominio/enlaces";
  import { fechaLocalISO, fechaMini, relativo } from "../lib/dominio/fechas";
  import { plural } from "../lib/dominio/texto";
  import type { PerfilRenta, Renta } from "../lib/dominio/tipos";
  import { abrirExterno } from "../lib/app/puente";
  import { ir, nav, regresar } from "../lib/ruta.svelte";
  import DeudaDialogo from "./DeudaDialogo.svelte";
  import { avisos } from "../lib/ui/avisos.svelte";
  import { IcoAgendar, IcoAgregar, IcoAtras, IcoBorrar, IcoEstrella } from "../lib/ui/iconos";

  const id = $derived(nav.actual.partes[1] ?? "");
  const hoy = fechaLocalISO();
  let verPasadas = $state(false);

  const rentas = $derived.by(() => {
    void almacen.version;
    const r = almacen.estado.rentas.filter((x) => (verPasadas ? x.fecha < hoy : x.fecha >= hoy));
    return verPasadas ? [...r].reverse() : r;
  });
  const notaDe = (rid: string) => almacen.estado.notasGuardadas.find((n) => n.rentaId === rid);

  // ---------- Editor ----------
  function vacia(fecha = hoy): Renta {
    return { id: "", cliente: "", telefono: "", fecha, horaInicio: "09:00", horaFin: "21:00", total: 0, extras: "", notas: "", equipo: {}, preciosEquipo: {} };
  }
  let r = $state<Renta>(vacia());
  let intento = $state(false);
  let errorEquipo = $state("");
  let deuda = $state(false);

  // El formulario se llena al entrar a una renta (o a "nueva"); lo que llegue de la nube no borra lo que se escribe
  $effect(() => {
    const clave = id;
    const fechaInicial = nav.actual.query.fecha;
    if (!clave) return;
    untrack(() => {
      const existente = clave !== "nueva" ? almacen.estado.rentas.find((x) => x.id === clave) : undefined;
      const nueva: Renta = existente ? JSON.parse(JSON.stringify(existente)) : vacia(fechaInicial || hoy);
      if (!nueva.preciosEquipo) nueva.preciosEquipo = {};
      r = nueva;
      intento = false;
      errorEquipo = "";
    });
  });

  const disp = $derived.by(() => {
    void almacen.version;
    return disponibilidad(almacen.estado, r.fecha, "", r.id);
  });
  const sumaPrecios = $derived(Object.entries(r.equipo).reduce((s, [eid, c]) => s + num(c) * num(r.preciosEquipo?.[eid]), 0));

  function cambiarCantidad(eid: string, v: string) {
    const c = num(v);
    const eq = { ...r.equipo };
    if (c > 0) eq[eid] = c;
    else delete eq[eid];
    r.equipo = eq;
    if (sumaPrecios > 0) r.total = sumaPrecios;
  }
  function cambiarPrecio(eid: string, v: string) {
    r.preciosEquipo = { ...(r.preciosEquipo || {}), [eid]: num(v) };
    const s = Object.entries(r.equipo).reduce((t, [k, c]) => t + num(c) * num(r.preciosEquipo?.[k]), 0);
    if (s > 0) r.total = s;
  }

  function cargarPerfil(p: PerfilRenta) {
    r = { ...r, cliente: p.cliente, telefono: p.telefono || "", horaInicio: p.horaInicio || "09:00", horaFin: p.horaFin || "21:00", total: num(p.total), extras: p.extras || "", notas: p.notas || "", equipo: { ...(p.equipo || {}) }, preciosEquipo: { ...(p.preciosEquipo || {}) } };
  }

  function validar(): boolean {
    intento = true;
    if (!r.cliente.trim() || !r.fecha) {
      document.getElementById(!r.cliente.trim() ? "re-cliente" : "re-fecha")?.focus();
      return false;
    }
    if (Object.keys(r.equipo).length === 0) {
      errorEquipo = "Elige al menos un equipo.";
      return false;
    }
    const faltan = faltantesDeEquipo(r.equipo, disp);
    if (faltan.length) {
      errorEquipo = "No alcanza el equipo ese día: " + faltan.join("; ") + ".";
      return false;
    }
    errorEquipo = "";
    return true;
  }

  function guardar(): Renta | null {
    if (!validar()) return null;
    return guardarRenta({ ...$state.snapshot(r), cliente: r.cliente.trim() } as Renta);
  }
</script>

{#if !id}
  <header class="cabeza">
    <h1>Rentas de equipo</h1>
    <div class="acciones">
      <a class="btn btn-primario" href="#/rentas/nueva"><IcoAgregar aria-hidden="true" />Nueva renta</a>
      <a class="btn btn-secundario" href="#/ajustes?seccion=equipo">Mi equipo</a>
    </div>
  </header>
  <div class="segmentado" role="group" aria-label="Qué rentas ver">
    <button type="button" aria-pressed={!verPasadas} onclick={() => (verPasadas = false)}>Próximas</button>
    <button type="button" aria-pressed={verPasadas} onclick={() => (verPasadas = true)}>Pasadas</button>
  </div>
  <p class="tenue pequeno conteo">{plural(rentas.length, "renta", "rentas")}</p>
  {#if rentas.length === 0}
    <div class="vacio">
      <strong>{verPasadas ? "No hay rentas pasadas." : "No hay rentas próximas."}</strong>
      <span>Al registrar una renta, el equipo queda apartado ese día y no se puede rentar dos veces.</span>
      <a class="btn btn-secundario" href="#/rentas/nueva">Registrar renta</a>
    </div>
  {:else}
    <ul class="lista">
      {#each rentas as re (re.id)}
        {@const nota = notaDe(re.id)}
        <li>
          <a class="renta" href="#/rentas/{re.id}">
            <span class="fecha"><span class="num">{fechaMini(re.fecha)}</span><span class="tenue mini">{relativo(re.fecha)}</span></span>
            <span class="info"><strong>{re.cliente}</strong><span class="tenue pequeno">{equipoTexto(re.equipo, almacen.estado.inventario)}</span></span>
            <span class="total"><span class="num">{dinero(re.total)}</span>{#if nota}<span class="tenue mini">Nota {nota.folio}</span>{/if}</span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}

  {#if almacen.estado.perfilesClientesRenta.length}
    <section class="perfiles" aria-labelledby="t-perfiles">
      <h2 id="t-perfiles">Clientes frecuentes</h2>
      <ul>
        {#each almacen.estado.perfilesClientesRenta as p (p.id)}
          <li>
            <span><strong>{p.cliente}</strong> <span class="tenue pequeno">{equipoTexto(p.equipo, almacen.estado.inventario)}{num(p.total) ? `, ${dinero(p.total)}` : ""}</span></span>
            <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Borrar cliente frecuente {p.cliente}" onclick={() => eliminarPerfil(p.id)}><IcoBorrar /></button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{:else}
  <a class="volver btn btn-texto" href="#/rentas"><IcoAtras aria-hidden="true" />Rentas</a>
  <h1>{id === "nueva" ? "Nueva renta" : `Renta de ${r.cliente}`}</h1>

  {#if almacen.estado.perfilesClientesRenta.length}
    <div class="frecuentes" role="group" aria-label="Clientes frecuentes">
      <span class="etiqueta">Clientes frecuentes:</span>
      {#each almacen.estado.perfilesClientesRenta as p (p.id)}
        <button type="button" class="btn btn-secundario btn-chico" onclick={() => cargarPerfil(p)}><IcoEstrella aria-hidden="true" />{p.cliente}</button>
      {/each}
    </div>
  {/if}

  <form class="formulario" onsubmit={(e) => { e.preventDefault(); if (guardar()) ir("/rentas", undefined, true); }} novalidate>
    <div class="rejilla">
      <div class="campo">
        <label for="re-fecha">Fecha</label>
        <input id="re-fecha" class="entrada" type="date" bind:value={r.fecha} aria-invalid={intento && !r.fecha} />
      </div>
      <div class="campo">
        <label for="re-cliente">Quién renta</label>
        <input id="re-cliente" class="entrada" bind:value={r.cliente} autocomplete="name" aria-invalid={intento && !r.cliente.trim()} />
        <span class="error-campo">{intento && !r.cliente.trim() ? "Escribe quién renta." : ""}</span>
      </div>
      <div class="campo"><label for="re-tel">Teléfono</label><input id="re-tel" class="entrada" type="tel" inputmode="tel" bind:value={r.telefono} /></div>
      <div class="campo"><label for="re-hi">Desde</label><input id="re-hi" class="entrada" type="time" bind:value={r.horaInicio} /></div>
      <div class="campo"><label for="re-hf">Hasta</label><input id="re-hf" class="entrada" type="time" bind:value={r.horaFin} /></div>
    </div>

    <fieldset>
      <legend>Equipo</legend>
      <table class="tabla equipo">
        <thead><tr><th>Equipo</th><th>Libres ese día</th><th>Cantidad</th><th>Precio c/u ($)</th></tr></thead>
        <tbody>
          {#each almacen.estado.inventario as eq (eq.id)}
            {@const d = disp[eq.id]}
            <tr>
              <td>{eq.nombre}</td>
              <td class="num"><span class="estado" class:estado-error={(d?.disponible ?? 0) === 0} class:estado-ok={(d?.disponible ?? 0) > 0}>{d?.disponible ?? eq.total} de {eq.total}</span></td>
              <td><label class="sr" for="re-c-{eq.id}">Cantidad de {eq.nombre}</label><input id="re-c-{eq.id}" class="entrada entrada-chica num" type="number" inputmode="numeric" min="0" max={d?.disponible ?? eq.total} value={r.equipo[eq.id] ?? 0} oninput={(e) => cambiarCantidad(eq.id, (e.currentTarget as HTMLInputElement).value)} /></td>
              <td><label class="sr" for="re-p-{eq.id}">Precio de {eq.nombre}</label><input id="re-p-{eq.id}" class="entrada entrada-chica num" type="number" inputmode="decimal" min="0" step="any" value={r.preciosEquipo?.[eq.id] ?? ""} oninput={(e) => cambiarPrecio(eq.id, (e.currentTarget as HTMLInputElement).value)} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if errorEquipo}<p class="error-campo" role="alert">{errorEquipo}</p>{/if}
    </fieldset>

    <div class="rejilla">
      <div class="campo">
        <label for="re-total">Total ($)</label>
        <input id="re-total" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={r.total} />
        <span class="ayuda">{sumaPrecios > 0 ? `Suma de precios: ${dinero(sumaPrecios)}` : "O pon los precios por equipo."}</span>
      </div>
      <div class="campo"><label for="re-extras">Extras o accesorios</label><input id="re-extras" class="entrada" bind:value={r.extras} placeholder="Baterías, tripié, memoria…" /><span class="ayuda">Sepáralos con comas.</span></div>
      <div class="campo"><label for="re-notas">Notas</label><input id="re-notas" class="entrada" bind:value={r.notas} placeholder="Deja INE en garantía…" /></div>
    </div>

    <div class="barra">
      <button type="button" class="btn btn-texto" onclick={() => regresar("/rentas")}>Cancelar</button>
      {#if id !== "nueva"}<button type="button" class="btn btn-texto" onclick={() => { eliminarRenta(r.id); ir("/rentas"); }}><IcoBorrar aria-hidden="true" />Borrar</button>{/if}
      <button type="button" class="btn btn-secundario" onclick={() => { if (r.cliente.trim() && Object.keys(r.equipo).length) { guardarPerfil($state.snapshot(r) as Renta); avisos.mostrar(`${r.cliente} quedó como cliente frecuente.`); } else validar(); }}><IcoEstrella aria-hidden="true" />Cliente frecuente</button>
      <button type="button" class="btn btn-secundario" onclick={() => abrirExterno(calendarDeRenta(r, almacen.estado.inventario))}><IcoAgendar aria-hidden="true" />Calendar</button>
      <button type="button" class="btn btn-secundario" onclick={() => { const g = guardar(); if (g) deuda = true; }}>Anotar saldo en cobros</button>
      <button type="button" class="btn btn-secundario" onclick={() => { const g = guardar(); if (g) ir("/notas/nueva", { renta: g.id }); }}>Pasar a nota</button>
      <button type="submit" class="btn btn-primario">Guardar renta</button>
    </div>
  </form>

  <DeudaDialogo abierto={deuda} alCerrar={() => (deuda = false)} sugerido={{ nombre: r.cliente, telefono: r.telefono, concepto: "Renta de equipo (" + equipoTexto(r.equipo, almacen.estado.inventario) + ")", fecha: r.fecha, monto: num(r.total) }} />
{/if}

<style>
  .cabeza { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-md); margin-bottom: var(--space-lg); }
  .conteo { margin: var(--space-sm) 0; }
  .lista { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .renta { display: grid; grid-template-columns: 5rem minmax(0, 1fr) auto; gap: var(--space-md); align-items: center; padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-rule); color: inherit; text-decoration: none; }
  @media (hover: hover) { .renta:hover strong { text-decoration: underline; } }
  .fecha, .info, .total { display: grid; min-width: 0; }
  .total { justify-items: end; font-weight: 600; }
  .perfiles { margin-top: var(--space-xl); display: grid; gap: var(--space-sm); }
  .perfiles ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .perfiles li { display: flex; justify-content: space-between; align-items: center; gap: var(--space-sm); padding: var(--space-2xs) 0; border-bottom: 1px solid var(--color-rule); }
  .volver { margin-left: calc(-1 * var(--space-sm)); margin-bottom: var(--space-xs); }
  h1 { margin-bottom: var(--space-md); }
  .frecuentes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs); margin-bottom: var(--space-lg); }
  .formulario { display: grid; gap: var(--space-lg); }
  fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: grid; gap: var(--space-sm); }
  legend { font-size: var(--text-lg); font-weight: 700; padding: 0; margin-bottom: var(--space-sm); }
  .equipo td { vertical-align: middle; }
  .equipo input { max-width: 7rem; }
  .barra { position: sticky; bottom: 0; z-index: var(--z-raised); display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-xs); padding: var(--space-sm) 0; background: var(--color-paper); border-top: 1px solid var(--color-rule); }
  @media (max-width: 60rem) { .barra { bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom)); } }
  @media (max-width: 40rem) {
    .cabeza .acciones { width: 100%; }
    .cabeza .acciones .btn { flex: 1 1 auto; }
    .equipo thead { display: none; }
    .equipo tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-2xs) var(--space-sm); padding: var(--space-xs) 0; border-bottom: 1px solid var(--color-rule); }
    .equipo td { display: block; padding: 0; border: 0; }
    .equipo td:nth-child(3), .equipo td:nth-child(4) { grid-column: span 1; }
    .barra { position: static; }
    .barra .btn { flex: 1 1 auto; }
  }
</style>
