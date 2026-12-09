<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { ETAPAS, etapa, estadoDeuda, retraso } from "../../lib/dominio/contratos";
  import { dinero } from "../../lib/dominio/dinero";
  import { fechaLocalISO, fechaMini, nombreMes, relativo } from "../../lib/dominio/fechas";
  import { normalizar, plural } from "../../lib/dominio/texto";
  import type { Evento } from "../../lib/dominio/tipos";
  import { cambiarQuery, ir, nav } from "../../lib/ruta.svelte";
  import ContratoAnterior from "./ContratoAnterior.svelte";
  import { IcoAgregar, IcoBuscar, IcoPrioridad } from "../../lib/ui/iconos";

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
</script>

<header class="cabeza">
  <h1>Contratos</h1>
  <div class="acciones">
    <a class="btn btn-primario" href="#/contratos/nuevo"><IcoAgregar aria-hidden="true" />Nuevo contrato</a>
    <button type="button" class="btn btn-secundario" onclick={() => (dialogoAnterior = true)}>Registrar contrato anterior</button>
  </div>
</header>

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

<p class="conteo tenue pequeno" aria-live="polite">{plural(lista.length, "contrato", "contratos")}</p>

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
  <table class="tabla tabla-contratos">
    <thead>
      <tr><th>Fecha</th><th>Cliente</th><th>Producción</th><th class="num">Pagado</th><th class="num">Falta</th></tr>
    </thead>
    <tbody>
      {#each lista as ev (ev.id)}
        {@const d = estadoDeuda(ev)}
        {@const et = etapa(ev)}
        <tr class="fila-enlace" onclick={() => ir(`/contratos/${ev.id}`)}>
          <td class="fecha">
            <span class="num">{fechaMini(ev.fecha)} {ev.fecha.slice(0, 4)}</span>
            <span class="tenue mini">{relativo(ev.fecha)}</span>
          </td>
          <td>
            <a class="cliente" href="#/contratos/{ev.id}" onclick={(e) => e.stopPropagation()}>{ev.cliente}</a>
            <span class="tenue mini">{ev.paqueteNombre || ""}</span>
            <span class="marcas">
              {#if ev.prioridad === "alta"}<span class="estado estado-error"><IcoPrioridad aria-hidden="true" />Prioridad</span>{/if}
              {#if ev.impreso === false && !ev.esEventoSinContrato}<span class="estado estado-aviso">Sin imprimir</span>{/if}
              {#if d.numSanciones > 0}<span class="estado estado-error">{plural(d.numSanciones, "recargo", "recargos")}</span>{/if}
            </span>
          </td>
          <td><span class="estado" class:estado-ok={et.id === "entregado" || et.id === "listo"} class:estado-marca={et.id === "proceso" || et.id === "seleccion"}>{et.corto}</span></td>
          <td class="num">{dinero(d.totalAbonado)}<span class="tenue mini"> de {dinero(ev.total)}</span></td>
          <td class="num">{#if d.deudaBase > 0}<strong>{dinero(d.deudaBase)}</strong>{:else}<span class="estado estado-ok">Pagado</span>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<ContratoAnterior abierto={dialogoAnterior} alCerrar={() => (dialogoAnterior = false)} />

<style>
  .cabeza { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-lg); }
  .herramientas { display: grid; gap: var(--space-sm); margin-bottom: var(--space-sm); }
  .buscar { position: relative; max-width: 28rem; }
  .buscar :global(svg) { position: absolute; left: var(--space-sm); top: 50%; transform: translateY(-50%); width: 18px; height: 18px; color: var(--color-ink-2); pointer-events: none; }
  .buscar .entrada { padding-left: var(--space-xl); }
  .filtro-extra { display: flex; align-items: center; gap: var(--space-xs); }
  .conteo { margin: var(--space-sm) 0; }
  .tabla-contratos td { vertical-align: middle; }
  .fecha { white-space: nowrap; }
  .fecha span, .tabla-contratos td > .tenue { display: block; }
  .cliente { font-weight: 600; color: var(--color-ink); text-decoration: none; }
  @media (hover: hover) { .cliente:hover { text-decoration: underline; } }
  .marcas { display: flex; flex-wrap: wrap; gap: var(--space-2xs); margin-top: var(--space-2xs); }
  .marcas:empty { display: none; }

  @media (max-width: 40rem) {
    .cabeza .acciones { width: 100%; }
    .cabeza .acciones .btn { flex: 1 1 auto; }
    .tabla-contratos thead { display: none; }
    .tabla-contratos, .tabla-contratos tbody, .tabla-contratos tr, .tabla-contratos td { display: block; }
    .tabla-contratos tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-2xs) var(--space-sm); padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-rule); }
    .tabla-contratos td { padding: 0; border: 0; }
    .tabla-contratos td:nth-child(1) { grid-column: 1; grid-row: 2; display: flex; gap: var(--space-xs); align-items: baseline; }
    .tabla-contratos td:nth-child(1) span { display: inline; }
    .tabla-contratos td:nth-child(2) { grid-column: 1; grid-row: 1; }
    .tabla-contratos td:nth-child(3) { grid-column: 2; grid-row: 1; justify-self: end; }
    .tabla-contratos td:nth-child(4) { display: none; }
    .tabla-contratos td:nth-child(5) { grid-column: 2; grid-row: 2; justify-self: end; }
  }
</style>
