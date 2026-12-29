<script lang="ts">
  import { almacen } from "../lib/datos/almacen.svelte";
  import { abonarNota, contrato, nota as buscarNota, registrarPago } from "../lib/datos/acciones";
  import { GRUPOS_COBRO, abonarDeuda, cobrosPendientes, cobrosPorGrupo, deudasPorPersona, mensajeRecordatorio, type Cobro, type OrigenCobro } from "../lib/dominio/cobros";
  import { dinero, num } from "../lib/dominio/dinero";
  import { whatsappCobroContrato } from "../lib/dominio/enlaces";
  import { fechaCorta, fechaLocalISO } from "../lib/dominio/fechas";
  import { enlaceWhatsApp, plural, primerNombre } from "../lib/dominio/texto";
  import { abrirExterno } from "../lib/app/puente";
  import { cambiarQuery, ir, nav } from "../lib/ruta.svelte";
  import Dialogo from "../lib/ui/Dialogo.svelte";
  import DeudaDialogo from "./DeudaDialogo.svelte";
  import Personas from "./Personas.svelte";
  import Titulo from "../lib/ui/Titulo.svelte";
  import { TONO, avance, claseTono } from "../lib/ui/tonos";
  import { IcoAgregar, IcoCobros, IcoContratos, IcoMensaje, IcoNotas, IcoPersonas, IcoSiguiente } from "../lib/ui/iconos";

  // Cada tipo de deuda lleva su propia cuenta: los eventos no se suman con lo que te deben personas ni con las notas.
  const grupoPedido = $derived(nav.actual.query.f || "");
  const grupo = $derived<OrigenCobro>(GRUPOS_COBRO.some((g) => g.id === grupoPedido) ? (grupoPedido as OrigenCobro) : "contrato");
  const vista = $derived(nav.actual.query.vista || "");

  const grupos = $derived.by(() => {
    void almacen.version;
    return cobrosPorGrupo(cobrosPendientes(almacen.estado));
  });
  const actual = $derived(grupos[grupo]);
  const personas = $derived(grupo === "deuda" ? deudasPorPersona(actual.cobros) : []);
  const info = $derived(GRUPOS_COBRO.find((g) => g.id === grupo)!);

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

  const nombreOrigen = { contrato: "Contrato", nota: "Nota", deuda: "Deuda de persona" } as const;
  const icono = { contrato: IcoContratos, deuda: IcoPersonas, nota: IcoNotas } as const;
  const tono = { contrato: TONO.contrato, deuda: TONO.deuda, nota: TONO.nota } as const;

  function recordarPersona(deudorId: string) {
    const p = almacen.estado.deudores.find((x) => x.id === deudorId);
    if (p) abrirExterno(enlaceWhatsApp(p.telefono, mensajeRecordatorio(p, almacen.estado.config.negocio)));
  }
</script>

{#if vista === "personas"}
  <Personas />
{:else}
  <Titulo Ico={IcoCobros} titulo="Cobros">
    {#snippet sub()}Eventos, personas y notas llevan cada uno su propia cuenta.{/snippet}
    {#if grupo === "deuda"}
      <button type="button" class="btn btn-primario" onclick={() => (dialogoDeuda = true)}><IcoAgregar aria-hidden="true" />Anotar deuda</button>
      <a class="btn btn-secundario" href="#/cobros?vista=personas"><IcoPersonas aria-hidden="true" />Historial</a>
    {:else if grupo === "contrato"}
      <a class="btn btn-secundario" href="#/contratos?f=con-saldo"><IcoContratos aria-hidden="true" />Contratos con saldo</a>
    {:else}
      <a class="btn btn-secundario" href="#/notas/nueva"><IcoAgregar aria-hidden="true" />Nueva nota</a>
    {/if}
  </Titulo>

  <div class="grupos" role="group" aria-label="Qué deudas ver">
    {#each GRUPOS_COBRO as g (g.id)}
      {@const G = grupos[g.id]}
      {@const Ico = icono[g.id]}
      <button type="button" class="grupo tarjeta {claseTono(tono[g.id])}" aria-pressed={grupo === g.id} onclick={() => cambiarQuery({ f: g.id, p: undefined })}>
        <span class="grupo-cabeza"><span class="insignia chica" class:llena={grupo === g.id} aria-hidden="true"><Ico /></span>{g.nombre}</span>
        <span class="grupo-total num" class:debe={G.total > 0}>{dinero(G.total)}</span>
        <span class="mini tenue">{G.cuantos ? plural(G.cuantos, g.singular, g.plural) : "Nada pendiente"}</span>
      </button>
    {/each}
  </div>

  <p class="resumen pequeno" aria-live="polite">
    {#if actual.total > 0}
      {#if grupo === "contrato"}Tus eventos te deben <strong class="num debe">{dinero(actual.total)}</strong> en {plural(actual.cuantos, "contrato", "contratos")}.
      {:else if grupo === "deuda"}{plural(actual.cuantos, "persona te debe", "personas te deben")} <strong class="num debe">{dinero(actual.total)}</strong>, aparte de los eventos.
      {:else}Falta cobrar <strong class="num debe">{dinero(actual.total)}</strong> en {plural(actual.cuantos, "nota", "notas")}.{/if}
    {/if}
  </p>

  {#if actual.cobros.length === 0}
    <div class="vacio">
      {#if grupo === "contrato"}
        <strong>Ningún evento tiene saldo pendiente.</strong>
        <span>Aquí aparecen los contratos que todavía no se liquidan, con su recargo si se atrasan.</span>
      {:else if grupo === "deuda"}
        <strong>Nadie te debe por fuera de los eventos.</strong>
        <span>Anota aquí lo que te deban personas: una renta, una edición, impresiones, un préstamo. Se lleva aparte de tus eventos.</span>
        <button type="button" class="btn btn-secundario" onclick={() => (dialogoDeuda = true)}>Anotar una deuda</button>
      {:else}
        <strong>Ninguna nota tiene saldo pendiente.</strong>
        <span>Aquí aparecen las notas en las que el cliente dejó solo un anticipo.</span>
      {/if}
    </div>
  {:else if grupo === "deuda"}
    <ul class="cobros">
      {#each personas as p (p.deudorId)}
        <li class="cobro tarjeta franja {claseTono(TONO.deuda)}">
          <button type="button" class="cobro-info" onclick={() => ir("/cobros", { vista: "personas", p: p.deudorId })}>
            <span class="quien">{p.quien}</span>
            <span class="tenue pequeno">{p.telefono || "Sin teléfono"} · {plural(p.cobros.length, "deuda", "deudas")}</span>
          </button>
          <div class="monto"><strong class="num debe">{dinero(p.resta)}</strong></div>
          <ul class="conceptos">
            {#each p.cobros as c (c.id)}
              <li>
                <span class="concepto-texto">
                  <span>{c.concepto}</span>
                  <span class="mini tenue num">{fechaCorta(c.fecha)} · pagó {dinero(c.pagado)} de {dinero(c.total)}</span>
                </span>
                <span class="num debe resta">{dinero(c.resta)}</span>
                <button type="button" class="btn btn-suave btn-chico tono-verde" onclick={() => abrirPago(c)} aria-label="Registrar pago de {c.concepto}"><IcoAgregar aria-hidden="true" />Pago</button>
              </li>
            {/each}
          </ul>
          <div class="acciones acc tono-verde">
            <button type="button" class="btn btn-texto btn-chico" onclick={() => recordarPersona(p.deudorId)} aria-label="Recordar a {p.quien} por WhatsApp"><IcoMensaje aria-hidden="true" />Recordar</button>
            <button type="button" class="btn btn-texto btn-chico tono-gris" onclick={() => ir("/cobros", { vista: "personas", p: p.deudorId })}>Historial<IcoSiguiente aria-hidden="true" /></button>
          </div>
        </li>
      {/each}
    </ul>
  {:else}
    <ul class="cobros">
      {#each actual.cobros as c (c.id)}
        <li class="cobro tarjeta franja {claseTono(TONO[c.origen])}">
          <button type="button" class="cobro-info" onclick={() => abrir(c)}>
            <span class="quien">{c.quien}</span>
            <span class="concepto tenue">{c.concepto}, {fechaCorta(c.fecha)}</span>
          </button>
          <div class="monto">
            <strong class="num debe">{dinero(c.resta)}</strong>
            {#if c.recargo > 0}<span class="chip tono-rosa num">+{dinero(c.recargo)} de recargo</span>{/if}
          </div>
          <div class="avance">
            <span class="progreso" style:--avance={avance(c.pagado, c.total)}><span></span></span>
            <span class="mini tenue num">Pagó {dinero(c.pagado)} de {dinero(c.total)}</span>
          </div>
          <div class="acciones acc tono-verde">
            <button type="button" class="btn btn-suave btn-chico" onclick={() => abrirPago(c)}><IcoAgregar aria-hidden="true" />Registrar pago</button>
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
    <button type="button" class="btn btn-primario tono-verde" onclick={guardarPago}>Guardar pago</button>
  {/snippet}
</Dialogo>

<DeudaDialogo abierto={dialogoDeuda} alCerrar={() => (dialogoDeuda = false)} />

<style>
  .grupos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-sm); margin-bottom: var(--space-sm); }
  .grupo { display: grid; gap: var(--space-3xs); justify-items: start; padding: var(--space-sm) var(--space-md); border: 2px solid transparent; text-align: left; font: inherit; color: inherit; cursor: pointer; min-width: 0; }
  .grupo[aria-pressed="true"] { border-color: var(--tono); background: var(--tono-suave); }
  .grupo-cabeza { display: flex; align-items: center; gap: var(--space-xs); font-weight: 700; color: var(--tono-fuerte); }
  .grupo-total { font-size: var(--text-xl); font-weight: 800; }
  @media (hover: hover) { .grupo:hover:not([aria-pressed="true"]) { border-color: var(--color-borde); } }
  .resumen { min-height: 1.5em; margin-bottom: var(--space-sm); color: var(--color-ink-2); }
  .cobros { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr)); gap: var(--space-sm); }
  .cobro { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-sm) var(--space-md); align-content: start; padding: var(--space-md) var(--space-md) var(--space-sm) var(--space-lg); }
  .cobro-info { display: grid; gap: var(--space-2xs); padding: 0; border: 0; background: transparent; text-align: left; color: inherit; font: inherit; cursor: pointer; min-width: 0; }
  .quien { font-weight: 700; font-size: var(--text-md); }
  @media (hover: hover) { .cobro-info:hover .quien { text-decoration: underline; } }
  .concepto { font-size: var(--text-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .monto { display: grid; justify-items: end; align-content: start; gap: var(--space-2xs); font-size: var(--text-xl); font-weight: 800; }
  .avance { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-sm); }
  .conceptos { grid-column: 1 / -1; list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2xs); }
  .conceptos li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: var(--space-sm); padding: var(--space-xs) var(--space-sm); border-radius: var(--radius-control); background: var(--color-paper); }
  .concepto-texto { display: grid; gap: var(--space-3xs); min-width: 0; font-size: var(--text-sm); font-weight: 600; }
  .resta { font-weight: 800; }
  .acc { grid-column: 1 / -1; padding-top: var(--space-xs); border-top: 1px solid var(--color-line); }
  .todo { justify-self: start; }
  @media (max-width: 40rem) {
    .grupos { gap: var(--space-xs); }
    .grupo { padding: var(--space-xs) var(--space-sm); }
    .grupo-cabeza { font-size: var(--text-sm); }
    .grupo-cabeza .insignia { display: none; }
    .grupo-total { font-size: var(--text-md); }
    .cobro { padding: var(--space-sm) var(--space-sm) var(--space-xs) var(--space-md); }
    .monto { font-size: var(--text-lg); }
    .acc .btn { flex: 1 1 auto; }
  }
</style>
