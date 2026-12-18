<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { ETAPAS, etapa, estadoDeuda, retraso } from "../../lib/dominio/contratos";
  import { dinero } from "../../lib/dominio/dinero";
  import { fechaLocalISO, MESES, nombreMes, relativo } from "../../lib/dominio/fechas";
  import { normalizar, plural } from "../../lib/dominio/texto";
  import type { Evento } from "../../lib/dominio/tipos";
  import { cambiarQuery, nav } from "../../lib/ruta.svelte";
  import { TONO_ETAPA, avance, claseTono } from "../../lib/ui/tonos";
  import Titulo from "../../lib/ui/Titulo.svelte";
  import ContratoAnterior from "./ContratoAnterior.svelte";
  import { IcoAgregar, IcoAnteriorContrato, IcoBuscar, IcoContratos, IcoPrioridad } from "../../lib/ui/iconos";

  const FILTROS = [
    { id: "activos", nombre: "Activos" },
    { id: "proximos", nombre: "Próximos" },
    { id: "con-saldo", nombre: "Con saldo" },
    { id: "sin-imprimir", nombre: "Sin imprimir" },
    { id: "atrasados", nombre: "Atrasados" },
    { id: "entregados", nombre: "Entregados" },
    { id: "todos", nombre: "Todos" },
  ];

  let dialogoAnterior = $state(false);
  const q = $derived(nav.actual.query);
  const filtro = $derived(q.f || "activos");
  let busqueda = $state(nav.actual.query.q || "");
  const hoy = fechaLocalISO();

  const lista = $derived.by(() => {
    void almacen.version;
    const e = almacen.estado;
    const texto = normalizar(busqueda);
    let r: Evento[] = e.eventos.filter((ev) => {
      const entregado = ev.estadoMaterial === "entregado";
      switch (filtro) {
        case "activos": return !entregado;
        case "proximos": return ev.fecha >= hoy;
        case "con-saldo": return estadoDeuda(ev).deudaBase > 0;
        case "sin-imprimir": return ev.impreso === false && !ev.esEventoSinContrato && !entregado;
        case "atrasados": return retraso(ev, e.config).atrasado;
        case "entregados": return entregado;
        default: return true;
      }
    });
    if (q.etapa) r = r.filter((ev) => (ev.estadoMaterial || "pendiente") === q.etapa);
    if (q.mes) r = r.filter((ev) => String(ev.fecha).startsWith(q.mes));
    if (texto) {
      r = r.filter((ev) => normalizar([ev.cliente, ev.telefono, ev.lugar, ev.dirRecepcion, ev.paqueteNombre, ev.fecha].join(" ")).includes(texto));
    }
    const desc = filtro === "entregados" || filtro === "todos";
    return [...r].sort((a, b) => (desc ? b.fecha.localeCompare(a.fecha) : a.fecha.localeCompare(b.fecha)));
  });

  let temporizador: ReturnType<typeof setTimeout>;
  function alBuscar() {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => cambiarQuery({ q: busqueda || undefined }), 300);
  }

  const etiquetaEtapa = $derived(q.etapa ? ETAPAS.find((x) => x.id === q.etapa)?.nombre : "");
  const porCobrar = $derived(lista.reduce((s, ev) => s + estadoDeuda(ev).deudaBase, 0));
  const mesCorto = (f: string) => (MESES[Number(f.slice(5, 7)) - 1] || "").slice(0, 3);
</script>

<Titulo Ico={IcoContratos} titulo="Contratos">
  {#snippet sub()}{plural(lista.length, "contrato", "contratos")} en esta vista{#if porCobrar > 0}, <strong class="debe num">{dinero(porCobrar)}</strong> por cobrar{/if}{/snippet}
  <a class="btn btn-primario" href="#/contratos/nuevo"><IcoAgregar aria-hidden="true" />Nuevo contrato</a>
  <button type="button" class="btn btn-secundario" onclick={() => (dialogoAnterior = true)}><IcoAnteriorContrato aria-hidden="true" />Contrato anterior</button>
</Titulo>

<div class="herramientas">
  <div class="buscar">
    <IcoBuscar aria-hidden="true" />
    <label class="sr" for="buscar-contratos">Buscar contratos</label>
    <input id="buscar-contratos" class="entrada" type="search" placeholder="Cliente, teléfono, lugar o fecha" bind:value={busqueda} oninput={alBuscar} autocomplete="off" />
  </div>
  <div class="segmentado" role="group" aria-label="Filtrar contratos">
    {#each FILTROS as f (f.id)}
      <button type="button" aria-pressed={filtro === f.id} onclick={() => cambiarQuery({ f: f.id })}>{f.nombre}</button>
    {/each}
  </div>
  {#if etiquetaEtapa || q.mes}
    <p class="filtro-extra pequeno">
      Mostrando {etiquetaEtapa ? `la etapa "${etiquetaEtapa}"` : ""}{etiquetaEtapa && q.mes ? " de " : ""}{q.mes ? nombreMes(q.mes) : ""}.
      <button type="button" class="btn btn-texto btn-chico" onclick={() => cambiarQuery({ etapa: undefined, mes: undefined })}>Quitar</button>
    </p>
  {/if}
</div>

<p class="sr" aria-live="polite">{plural(lista.length, "contrato", "contratos")}</p>

{#if lista.length === 0}
  <div class="vacio">
    {#if almacen.estado.eventos.length === 0}
      <strong>Todavía no tienes contratos.</strong>
      <span>Crea uno nuevo o registra los que hiciste en papel para verlos en la agenda y en cobros.</span>
      <a class="btn btn-primario" href="#/contratos/nuevo">Nuevo contrato</a>
    {:else}
      <strong>Ningún contrato coincide.</strong>
      <span>Prueba con otro filtro o búsqueda.</span>
      <button type="button" class="btn btn-secundario" onclick={() => { busqueda = ""; cambiarQuery({ f: "todos", q: undefined, etapa: undefined, mes: undefined }); }}>Ver todos</button>
    {/if}
  </div>
{:else}
  <ul class="contratos">
    {#each lista as ev (ev.id)}
      {@const d = estadoDeuda(ev)}
      {@const et = etapa(ev)}
      <li>
        <a class="contrato tarjeta" href="#/contratos/{ev.id}">
          <span class="fecha-bloque" class:pasada={ev.fecha < hoy}>
            <span class="fecha-dia num">{Number(ev.fecha.slice(8, 10)) || "?"}</span>
            <span class="fecha-mes">{mesCorto(ev.fecha)}{ev.fecha.slice(0, 4) !== hoy.slice(0, 4) ? ` ${ev.fecha.slice(2, 4)}` : ""}</span>
          </span>
          <span class="info">
            <span class="cliente">{ev.cliente}</span>
            <span class="paquete">{ev.paqueteNombre || "Sin paquete"} · {relativo(ev.fecha)}</span>
            <span class="marcas">
              <span class="chip punto {claseTono(TONO_ETAPA[et.id])}">{et.corto}</span>
              {#if ev.prioridad === "alta"}<span class="chip tono-rosa"><IcoPrioridad aria-hidden="true" />Prioridad</span>{/if}
              {#if ev.impreso === false && !ev.esEventoSinContrato}<span class="chip tono-ambar">Sin imprimir</span>{/if}
              {#if d.numSanciones > 0}<span class="chip tono-rosa">{plural(d.numSanciones, "recargo", "recargos")}</span>{/if}
            </span>
          </span>
          <span class="pago">
            {#if d.deudaBase > 0}
              <span class="falta"><span class="debe num">{dinero(d.deudaBase)}</span> <span class="mini tenue">falta</span></span>
            {:else}
              <span class="chip tono-verde">Pagado</span>
            {/if}
            <span class="progreso" class:completa={d.deudaBase <= 0} style:--avance={avance(d.totalAbonado, Number(ev.total) || 0)}><span></span></span>
            <span class="mini tenue num">Pagó {dinero(d.totalAbonado)} de {dinero(ev.total)}</span>
          </span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<ContratoAnterior abierto={dialogoAnterior} alCerrar={() => (dialogoAnterior = false)} />

<style>
  .herramientas { display: grid; gap: var(--space-sm); margin-bottom: var(--space-md); }
  .buscar { position: relative; max-width: 28rem; }
  .buscar :global(svg) { position: absolute; left: var(--space-sm); top: 50%; transform: translateY(-50%); width: 18px; height: 18px; color: var(--color-ink-2); pointer-events: none; }
  .buscar .entrada { padding-left: var(--space-xl); }
  .filtro-extra { display: flex; align-items: center; gap: var(--space-xs); }

  .contratos { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 30rem), 1fr)); gap: var(--space-sm); }
  .contrato { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-md); align-items: center; padding: var(--space-md); height: 100%; }
  .fecha-bloque { display: grid; justify-items: center; align-content: center; width: 56px; height: 60px; border-radius: 12px; background: var(--turquesa-suave); color: var(--turquesa-fuerte); line-height: 1.05; }
  .fecha-bloque.pasada { background: var(--color-paper-2); color: var(--color-ink-2); }
  .fecha-dia { font-size: var(--text-xl); font-weight: 800; }
  .fecha-mes { font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
  .info { display: grid; gap: var(--space-3xs); min-width: 0; }
  .cliente { font-weight: 700; font-size: var(--text-md); }
  .paquete { font-size: var(--text-sm); color: var(--color-ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .marcas { display: flex; flex-wrap: wrap; gap: var(--space-2xs); margin-top: var(--space-2xs); }
  .pago { display: grid; justify-items: end; gap: var(--space-2xs); min-width: 7.5rem; }
  .falta { font-size: var(--text-lg); font-weight: 800; white-space: nowrap; }
  .pago .progreso { width: 100%; }

  @media (max-width: 40rem) {
    .contrato { grid-template-columns: auto minmax(0, 1fr); gap: var(--space-sm) var(--space-sm); padding: var(--space-sm); }
    .fecha-bloque { width: 48px; height: 54px; }
    .pago { grid-column: 1 / -1; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; justify-items: start; gap: var(--space-sm); min-width: 0; }
    .falta { font-size: var(--text-md); }
    .pago > .mini { justify-self: end; }
  }
</style>
