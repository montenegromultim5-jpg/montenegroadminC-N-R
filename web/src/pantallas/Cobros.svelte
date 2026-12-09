<script lang="ts">
  import { almacen } from "../lib/datos/almacen.svelte";
  import { abonarNota, contrato, nota as buscarNota, registrarPago } from "../lib/datos/acciones";
  import { abonarDeuda, cobrosPendientes, mensajeRecordatorio, totalPorCobrar, type Cobro } from "../lib/dominio/cobros";
  import { dinero, num } from "../lib/dominio/dinero";
  import { whatsappCobroContrato } from "../lib/dominio/enlaces";
  import { fechaCorta, fechaLocalISO } from "../lib/dominio/fechas";
  import { enlaceWhatsApp, plural, primerNombre } from "../lib/dominio/texto";
  import { abrirExterno } from "../lib/app/puente";
  import { cambiarQuery, ir, nav } from "../lib/ruta.svelte";
  import Dialogo from "../lib/ui/Dialogo.svelte";
  import DeudaDialogo from "./DeudaDialogo.svelte";
  import Personas from "./Personas.svelte";
  import { IcoAgregar, IcoMensaje } from "../lib/ui/iconos";

  const FILTROS = [
    { id: "todo", nombre: "Todo" },
    { id: "contrato", nombre: "Contratos" },
    { id: "nota", nombre: "Notas" },
    { id: "deuda", nombre: "Otras deudas" },
  ];
  const filtro = $derived(nav.actual.query.f || "todo");
  const vista = $derived(nav.actual.query.vista || "");

  const cobros = $derived.by(() => {
    void almacen.version;
    return cobrosPendientes(almacen.estado);
  });
  const visibles = $derived(filtro === "todo" ? cobros : cobros.filter((c) => c.origen === filtro));
  const total = $derived(totalPorCobrar(visibles));

  let dialogoDeuda = $state(false);
  let cobrando = $state<Cobro | null>(null);
  let pago = $state({ monto: "", fecha: fechaLocalISO(), nota: "" });
  let errorPago = $state("");

  function abrirPago(c: Cobro) {
    cobrando = c;
    pago = { monto: "", fecha: fechaLocalISO(), nota: "" };
    errorPago = "";
  }

  function guardarPago() {
    const c = cobrando;
    if (!c) return;
    const m = num(pago.monto);
    if (m <= 0) {
      errorPago = "Escribe cuánto pagó.";
      document.getElementById("cob-monto")?.focus();
      return;
    }
    if (c.ref.eventoId) registrarPago(c.ref.eventoId, { monto: m, fecha: pago.fecha, nota: pago.nota });
    else if (c.ref.notaId) abonarNota(c.ref.notaId, m);
    else if (c.ref.deudorId) {
      const p = almacen.estado.deudores.find((x) => x.id === c.ref.deudorId);
      const d = p?.deudas.find((x) => x.id === c.ref.deudaId);
      if (p && d) {
        abonarDeuda(p, d, m, pago.fecha, pago.nota);
        almacen.guardar();
      }
    }
    cobrando = null;
  }

  function recordar(c: Cobro) {
    if (c.ref.eventoId) {
      const ev = contrato(c.ref.eventoId);
      if (ev) abrirExterno(whatsappCobroContrato(ev, almacen.estado.config));
    } else if (c.ref.deudorId) {
      const p = almacen.estado.deudores.find((x) => x.id === c.ref.deudorId);
      if (p) abrirExterno(enlaceWhatsApp(p.telefono, mensajeRecordatorio(p, almacen.estado.config.negocio)));
    } else if (c.ref.notaId) {
      const n = buscarNota(c.ref.notaId);
      if (n) abrirExterno(enlaceWhatsApp(n.telefono, `Hola ${primerNombre(n.cliente)}, te saluda ${almacen.estado.config.negocio}. Te recordamos el saldo de tu nota ${n.folio} del ${fechaCorta(n.fecha)}: restan ${dinero(c.resta)} de ${dinero(c.total)}. ¡Gracias!`));
    }
  }

  function abrir(c: Cobro) {
    if (c.ref.eventoId) ir(`/contratos/${c.ref.eventoId}`);
    else if (c.ref.notaId) ir(`/notas/${c.ref.notaId}`);
    else ir("/cobros", { vista: "personas", p: c.ref.deudorId });
  }

  const nombreOrigen = { contrato: "Contrato", nota: "Nota", deuda: "Deuda" } as const;
</script>

{#if vista === "personas"}
  <Personas />
{:else}
  <header class="cabeza">
    <div>
      <h1>Cobros</h1>
      <p class="tenue">Te deben <strong class="num total">{dinero(total)}</strong>{filtro === "todo" ? "" : ` en ${FILTROS.find((x) => x.id === filtro)?.nombre.toLowerCase()}`}.</p>
    </div>
    <div class="acciones">
      <button type="button" class="btn btn-primario" onclick={() => (dialogoDeuda = true)}><IcoAgregar aria-hidden="true" />Anotar deuda</button>
      <a class="btn btn-secundario" href="#/cobros?vista=personas">Personas y su historial</a>
    </div>
  </header>

  <div class="segmentado" role="group" aria-label="Filtrar cobros">
    {#each FILTROS as f (f.id)}
      <button type="button" aria-pressed={filtro === f.id} onclick={() => cambiarQuery({ f: f.id })}>{f.nombre}</button>
    {/each}
  </div>

  {#if visibles.length === 0}
    <div class="vacio espacio">
      <strong>Nadie te debe {filtro === "todo" ? "nada" : "en esta sección"}.</strong>
      <span>Aquí aparecen los saldos de contratos y notas, y las deudas que anotes (por ejemplo, una renta que no te pagaron completa).</span>
      <button type="button" class="btn btn-secundario" onclick={() => (dialogoDeuda = true)}>Anotar una deuda</button>
    </div>
  {:else}
    <p class="tenue pequeno conteo">{plural(visibles.length, "saldo pendiente", "saldos pendientes")}</p>
    <ul class="cobros">
      {#each visibles as c (c.id)}
        <li class="cobro">
          <button type="button" class="cobro-info" onclick={() => abrir(c)}>
            <span class="quien">{c.quien}</span>
            <span class="concepto tenue">{nombreOrigen[c.origen]}: {c.concepto}, {fechaCorta(c.fecha)}</span>
            <span class="pagado tenue pequeno num">Pagó {dinero(c.pagado)} de {dinero(c.total)}</span>
          </button>
          <div class="monto">
            <strong class="num">{dinero(c.resta)}</strong>
            {#if c.recargo > 0}<span class="estado estado-error num">+{dinero(c.recargo)} de recargo</span>{/if}
          </div>
          <div class="acciones acc">
            <button type="button" class="btn btn-secundario btn-chico" onclick={() => abrirPago(c)}>Registrar pago</button>
            <button type="button" class="btn btn-texto btn-chico" onclick={() => recordar(c)} aria-label="Recordar a {c.quien} por WhatsApp"><IcoMensaje aria-hidden="true" />Recordar</button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<Dialogo abierto={cobrando !== null} titulo={cobrando ? `Pago de ${cobrando.quien}` : ""} alCerrar={() => (cobrando = null)}>
  {#if cobrando}
    <p class="pequeno">{nombreOrigen[cobrando.origen]}: {cobrando.concepto}. Falta <strong class="num">{dinero(cobrando.resta)}</strong>.</p>
    <div class="rejilla-2">
      <div class="campo">
        <label for="cob-monto">Monto ($)</label>
        <input id="cob-monto" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={pago.monto} aria-invalid={Boolean(errorPago)} aria-describedby="cob-err" />
        <span id="cob-err" class="error-campo">{errorPago}</span>
      </div>
      {#if cobrando.origen !== "nota"}
        <div class="campo"><label for="cob-fecha">Fecha</label><input id="cob-fecha" class="entrada" type="date" bind:value={pago.fecha} /></div>
      {/if}
    </div>
    {#if cobrando.origen !== "nota"}
      <div class="campo"><label for="cob-nota">Nota</label><input id="cob-nota" class="entrada" bind:value={pago.nota} placeholder="Efectivo, transferencia…" /></div>
    {/if}
    <button type="button" class="btn btn-texto btn-chico todo" onclick={() => (pago.monto = String(cobrando?.resta ?? ""))}>Pagó todo lo que falta</button>
  {/if}
  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={() => (cobrando = null)}>Cancelar</button>
    <button type="button" class="btn btn-primario" onclick={guardarPago}>Guardar pago</button>
  {/snippet}
</Dialogo>

<DeudaDialogo abierto={dialogoDeuda} alCerrar={() => (dialogoDeuda = false)} />

<style>
  .cabeza { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: var(--space-md); margin-bottom: var(--space-lg); }
  .total { color: var(--color-ink); font-size: var(--text-lg); }
  .conteo { margin: var(--space-md) 0 var(--space-xs); }
  .espacio { margin-top: var(--space-lg); }
  .cobros { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .cobro { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-sm) var(--space-lg); align-items: center; padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-rule); }
  .cobro-info { display: grid; gap: var(--space-3xs); padding: 0; border: 0; background: transparent; text-align: left; color: inherit; font: inherit; cursor: pointer; min-width: 0; }
  .quien { font-weight: 600; }
  @media (hover: hover) { .cobro-info:hover .quien { text-decoration: underline; } }
  .concepto { font-size: var(--text-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .monto { display: grid; justify-items: end; gap: var(--space-3xs); font-size: var(--text-lg); }
  .todo { justify-self: start; }
  @media (max-width: 40rem) {
    .cabeza .acciones { width: 100%; }
    .cabeza .acciones .btn { flex: 1 1 auto; }
    .cobro { grid-template-columns: minmax(0, 1fr) auto; }
    .acc { grid-column: 1 / -1; }
    .acc .btn { flex: 1 1 auto; }
  }
</style>
