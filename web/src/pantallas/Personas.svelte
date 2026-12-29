<script lang="ts">
  // Personas que te deben (o te debieron) por fuera de contratos y notas, con su historial de pagos.
  import { almacen, tocar } from "../lib/datos/almacen.svelte";
  import { fraseDeuda, mensajeRecordatorio, pagadoDeuda, restaDeuda, restaDeudor } from "../lib/dominio/cobros";
  import { dinero } from "../lib/dominio/dinero";
  import { fechaCorta } from "../lib/dominio/fechas";
  import { enlaceWhatsApp, normalizar, plural } from "../lib/dominio/texto";
  import type { Deuda, Deudor } from "../lib/dominio/tipos";
  import { abrirExterno } from "../lib/app/puente";
  import { avisos } from "../lib/ui/avisos.svelte";
  import { nav } from "../lib/ruta.svelte";
  import DeudaDialogo from "./DeudaDialogo.svelte";
  import Titulo from "../lib/ui/Titulo.svelte";
  import { IcoAgregar, IcoAtras, IcoBorrar, IcoEditar, IcoMensaje, IcoPersonas } from "../lib/ui/iconos";

  let busqueda = $state("");
  let soloConSaldo = $state(false);
  let editando = $state<{ persona: Deudor | null; deuda: Deuda | null } | null>(null);

  const personas = $derived.by(() => {
    void almacen.version;
    const q = normalizar(busqueda);
    return almacen.estado.deudores
      .filter((p) => (!soloConSaldo || restaDeudor(p) > 0) && (!q || normalizar(p.nombre + " " + p.deudas.map((d) => d.concepto).join(" ")).includes(q)))
      .slice()
      .sort((a, b) => restaDeudor(b) - restaDeudor(a) || a.nombre.localeCompare(b.nombre));
  });
  const enfocada = $derived(nav.actual.query.p || "");

  function guardar() {
    almacen.guardar();
  }

  function borrarAbono(p: Deudor, d: Deuda, id: string) {
    const i = d.abonos.findIndex((a) => a.id === id);
    if (i < 0) return;
    const [quitado] = d.abonos.splice(i, 1);
    tocar(p);
    guardar();
    avisos.conDeshacer("Pago borrado.", () => {
      d.abonos.splice(i, 0, quitado);
      tocar(p);
      guardar();
    });
  }

  function borrarDeuda(p: Deudor, d: Deuda) {
    const i = p.deudas.indexOf(d);
    p.deudas.splice(i, 1);
    tocar(p);
    guardar();
    avisos.conDeshacer(`Deuda "${d.concepto}" borrada.`, () => {
      p.deudas.splice(i, 0, d);
      tocar(p);
      guardar();
    });
  }

  function borrarPersona(p: Deudor) {
    const lista = almacen.estado.deudores;
    const i = lista.indexOf(p);
    lista.splice(i, 1);
    guardar();
    avisos.conDeshacer(`${p.nombre} y su historial se borraron.`, () => {
      lista.splice(i, 0, p);
      guardar();
    });
  }
</script>

<a class="volver btn btn-texto" href="#/cobros?f=deuda"><IcoAtras aria-hidden="true" />Cobros</a>
<Titulo Ico={IcoPersonas} titulo="Personas y su historial">
  {#snippet sub()}Deudas que anotaste a mano (rentas, ediciones, impresiones…), con todos sus pagos. Los saldos de contratos y notas están en sus propias fichas.{/snippet}
  <button type="button" class="btn btn-primario" onclick={() => (editando = { persona: null, deuda: null })}><IcoAgregar aria-hidden="true" />Anotar deuda</button>
</Titulo>

<div class="herramientas">
  <label class="sr" for="buscar-personas">Buscar personas</label>
  <input id="buscar-personas" class="entrada" type="search" placeholder="Buscar persona o concepto" bind:value={busqueda} />
  <label class="casilla"><input type="checkbox" bind:checked={soloConSaldo} />Solo con saldo</label>
</div>

{#if personas.length === 0}
  <div class="vacio"><strong>{almacen.estado.deudores.length ? "Nadie coincide con la búsqueda." : "Todavía no anotas deudas."}</strong></div>
{:else}
  <div class="personas">
    {#each personas as p (p.id)}
      {@const resta = restaDeudor(p)}
      <details class="persona tarjeta franja" class:tono-verde={resta <= 0} open={enfocada === p.id || personas.length === 1}>
        <summary>
          <span class="nombre">{p.nombre}</span>
          <span class="tenue pequeno">{p.telefono || "Sin teléfono"}, {plural(p.deudas.length, "deuda", "deudas")}</span>
          <span class="saldo num" class:debe={resta > 0} class:pagado-ok={resta <= 0}>{resta > 0 ? `Resta ${dinero(resta)}` : "Al corriente"}</span>
        </summary>
        <div class="cuerpo">
          {#each p.deudas as d (d.id)}
            <div class="deuda">
              <p><strong>{d.concepto}</strong> <span class="tenue pequeno">{fechaCorta(d.fecha)}, total {dinero(d.monto)}</span></p>
              <p class="pequeno">{fraseDeuda(d.concepto, d.fecha, d.monto, pagadoDeuda(d))}</p>
              {#if d.nota}<p class="tenue pequeno">{d.nota}</p>{/if}
              {#if d.abonos.length}
                <ul class="abonos">
                  {#each d.abonos as a (a.id)}
                    <li>
                      <span class="num">{fechaCorta(a.fecha)}</span><span>{a.nota || "Pago"}</span><strong class="num pagado-ok">+{dinero(a.monto)}</strong>
                      <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Borrar este pago" onclick={() => borrarAbono(p, d, a.id)}><IcoBorrar /></button>
                    </li>
                  {/each}
                </ul>
              {/if}
              <div class="acciones">
                {#if restaDeuda(d) > 0}<span class="chip tono-rosa num">Resta {dinero(restaDeuda(d))}</span>{:else}<span class="chip tono-verde">Liquidado</span>{/if}
                <button type="button" class="btn btn-texto btn-chico" onclick={() => (editando = { persona: p, deuda: d })}><IcoEditar aria-hidden="true" />Editar</button>
                <button type="button" class="btn btn-texto btn-chico" onclick={() => borrarDeuda(p, d)}><IcoBorrar aria-hidden="true" />Borrar</button>
              </div>
            </div>
          {/each}
          <div class="acciones">
            <button type="button" class="btn btn-secundario btn-chico" onclick={() => (editando = { persona: p, deuda: null })}><IcoAgregar aria-hidden="true" />Otra deuda</button>
            {#if resta > 0}
              <button type="button" class="btn btn-suave btn-chico tono-verde" onclick={() => abrirExterno(enlaceWhatsApp(p.telefono, mensajeRecordatorio(p, almacen.estado.config.negocio)))}><IcoMensaje aria-hidden="true" />Recordar por WhatsApp</button>
            {/if}
            <button type="button" class="btn btn-texto btn-chico" onclick={() => borrarPersona(p)}>Borrar persona</button>
          </div>
        </div>
      </details>
    {/each}
  </div>
{/if}

<DeudaDialogo abierto={editando !== null} persona={editando?.persona} deuda={editando?.deuda} alCerrar={() => (editando = null)} />

<style>
  .volver { margin-left: calc(-1 * var(--space-sm)); margin-bottom: var(--space-xs); }
  .herramientas { display: flex; flex-wrap: wrap; gap: var(--space-md); align-items: center; margin-bottom: var(--space-md); }
  .herramientas .entrada { max-width: 24rem; }
  .personas { display: grid; gap: var(--space-xs); }
  summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-3xs) var(--space-md); padding: var(--space-sm) var(--space-md) var(--space-sm) var(--space-lg); cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  .nombre { font-weight: 700; }
  .saldo { grid-row: 1 / span 2; grid-column: 2; align-self: center; font-weight: 800; }
  .cuerpo { display: grid; gap: var(--space-md); padding: 0 var(--space-md) var(--space-md) var(--space-lg); }
  .deuda { display: grid; gap: var(--space-2xs); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-control); background: var(--color-paper); }
  .abonos { list-style: none; margin: var(--space-2xs) 0; padding: 0; display: grid; }
  .abonos li { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr) auto auto; gap: var(--space-sm); align-items: center; font-size: var(--text-sm); }
</style>
