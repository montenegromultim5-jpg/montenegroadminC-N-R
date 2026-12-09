<script lang="ts">
  import { almacen } from "../lib/datos/almacen.svelte";
  import { proximas, type Cita } from "../lib/dominio/agenda";
  import { cobrosPendientes, totalPorCobrar } from "../lib/dominio/cobros";
  import { ETAPAS, retraso } from "../lib/dominio/contratos";
  import { dinero } from "../lib/dominio/dinero";
  import { balance } from "../lib/dominio/finanzas";
  import { diasHasta, fechaLarga, fechaLocalISO, MESES } from "../lib/dominio/fechas";
  import { retrasoNota } from "../lib/dominio/notas";
  import { urlMaps } from "../lib/dominio/enlaces";
  import { plural } from "../lib/dominio/texto";
  import { abrirExterno } from "../lib/app/puente";
  import { ir } from "../lib/ruta.svelte";
  import ContratoAnterior from "./contratos/ContratoAnterior.svelte";
  import { IcoAgregar, IcoLugar, IcoSiguiente } from "../lib/ui/iconos";

  let dialogoAnterior = $state(false);
  const hoy = fechaLocalISO();
  const mes = hoy.slice(0, 7);
  const nombreDelMes = MESES[Number(mes.slice(5)) - 1];

  const datos = $derived.by(() => {
    void almacen.version;
    const e = almacen.estado;
    const citas = proximas(e, 14);
    const porDia = new Map<string, Cita[]>();
    for (const c of citas) {
      if (!porDia.has(c.fecha)) porDia.set(c.fecha, []);
      porDia.get(c.fecha)!.push(c);
    }
    const cobros = cobrosPendientes(e);
    const b = balance(e, mes);
    const activos = e.eventos.filter((ev) => (ev.estadoMaterial || "pendiente") !== "entregado");
    const etapas = ETAPAS.filter((x) => x.id !== "entregado").map((x) => ({ ...x, contratos: activos.filter((ev) => (ev.estadoMaterial || "pendiente") === x.id) }));
    const conRecargo = e.eventos.filter((ev) => cobros.some((c) => c.ref.eventoId === ev.id && c.recargo > 0));
    const atrasados = activos.filter((ev) => retraso(ev, e.config).atrasado && ev.fecha < hoy);
    const sinImprimir = activos.filter((ev) => ev.impreso === false && !ev.esEventoSinContrato);
    const notasAtrasadas = e.notasGuardadas.filter((n) => retrasoNota(n, e.config).atrasada);
    return { dias: [...porDia.entries()], porCobrar: totalPorCobrar(cobros), personas: new Set(cobros.map((c) => c.quien.trim().toLowerCase())).size, b, etapas, conRecargo, atrasados, sinImprimir, notasAtrasadas };
  });

  function tituloDia(f: string): string {
    const d = diasHasta(f);
    if (d === 0) return "Hoy";
    if (d === 1) return "Mañana";
    const t = fechaLarga(f);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function abrirCita(c: Cita) {
    if (c.tipo === "evento") ir(`/contratos/${c.id}`);
    else if (c.tipo === "renta") ir(`/rentas/${c.id}`);
    else ir("/calendario", { dia: c.fecha });
  }

  const nombreTipo = { evento: "Evento", sesion: "Sesión", renta: "Renta" } as const;
  const titulo = (() => {
    const t = fechaLarga(hoy);
    return t.charAt(0).toUpperCase() + t.slice(1);
  })();
</script>

<header class="cabeza">
  <h1>{titulo}</h1>
  <div class="acciones">
    <a class="btn btn-primario" href="#/contratos/nuevo"><IcoAgregar aria-hidden="true" />Nuevo contrato</a>
    <button type="button" class="btn btn-secundario" onclick={() => (dialogoAnterior = true)}>Registrar contrato anterior</button>
    <a class="btn btn-secundario" href="#/notas/nueva">Nueva nota</a>
  </div>
</header>

<section class="cifras" aria-label="Resumen de dinero">
  <a class="cifra-bloque" href="#/cobros">
    <span class="cifra-titulo">Te deben</span>
    <span class="cifra num">{dinero(datos.porCobrar)}</span>
    <span class="cifra-nota">{datos.personas ? plural(datos.personas, "persona", "personas") : "Nadie tiene saldo"}</span>
  </a>
  <div class="cifra-bloque">
    <span class="cifra-titulo">Cobrado en {nombreDelMes}</span>
    <span class="cifra num">{dinero(datos.b.cobradoEnElMes)}</span>
    <span class="cifra-nota">Pagos registrados este mes</span>
  </div>
  <a class="cifra-bloque" href="#/contratos?mes={mes}">
    <span class="cifra-titulo">Contratos de {nombreDelMes}</span>
    <span class="cifra num">{dinero(datos.b.bruto)}</span>
    <span class="cifra-nota">{plural(datos.b.eventos, "evento", "eventos")}, te quedan {dinero(datos.b.neto)} libres</span>
  </a>
</section>

<div class="columnas">
  <section class="agenda" aria-labelledby="t-agenda">
    <div class="encabezado-seccion">
      <h2 id="t-agenda">Próximos 14 días</h2>
      <a class="btn btn-texto" href="#/calendario">Calendario</a>
    </div>
    {#if datos.dias.length === 0}
      <div class="vacio">
        <strong>No tienes nada agendado en los próximos 14 días.</strong>
        <span>Los eventos, sesiones y rentas aparecen aquí con lo que falta por cobrar.</span>
        <a class="btn btn-secundario" href="#/calendario">Abrir el calendario</a>
      </div>
    {:else}
      <ol class="dias">
        {#each datos.dias as [fecha, citas] (fecha)}
          <li>
            <h3 class="dia" class:hoy={fecha === hoy}>{tituloDia(fecha)}</h3>
            <ul class="citas">
              {#each citas as c (c.tipo + c.id)}
                <li class="cita">
                  <button type="button" class="cita-boton" onclick={() => abrirCita(c)}>
                    <span class="hora num">{c.hora || "Todo el día"}</span>
                    <span class="cita-texto">
                      <span class="cita-titulo">{c.titulo}</span>
                      <span class="cita-detalle">{nombreTipo[c.tipo]}: {c.detalle}</span>
                    </span>
                    {#if c.saldo > 0}<span class="estado estado-aviso num">Falta {dinero(c.saldo)}</span>{/if}
                  </button>
                  {#if c.lugar || c.mapsUrl}
                    <button type="button" class="btn btn-texto btn-chico lugar" onclick={() => abrirExterno(urlMaps(c.mapsUrl, c.lugar))}>
                      <IcoLugar aria-hidden="true" /><span>{c.lugar || "Ver ubicación"}</span>
                    </button>
                  {/if}
                </li>
              {/each}
            </ul>
          </li>
        {/each}
      </ol>
    {/if}
  </section>

  <div class="lado">
    <section aria-labelledby="t-produccion">
      <div class="encabezado-seccion">
        <h2 id="t-produccion">Producción</h2>
        <a class="btn btn-texto" href="#/contratos?f=activos">Ver todo</a>
      </div>
      <ul class="etapas">
        {#each datos.etapas as et (et.id)}
          <li>
            <a class="etapa" href="#/contratos?etapa={et.id}">
              <span class="etapa-num num">{et.contratos.length}</span>
              <span class="etapa-texto">
                <span class="etapa-nombre">{et.nombre}</span>
                <span class="etapa-clientes">{et.contratos.length ? et.contratos.slice(0, 3).map((c) => c.cliente).join(", ") + (et.contratos.length > 3 ? ` y ${et.contratos.length - 3} más` : "") : et.detalle}</span>
              </span>
              <IcoSiguiente aria-hidden="true" />
            </a>
          </li>
        {/each}
      </ul>
    </section>

    {#if datos.conRecargo.length || datos.atrasados.length || datos.sinImprimir.length || datos.notasAtrasadas.length}
      <section aria-labelledby="t-atencion">
        <h2 id="t-atencion">Necesita tu atención</h2>
        <ul class="pendientes">
          {#if datos.conRecargo.length}
            <li><a href="#/cobros?f=contrato">{plural(datos.conRecargo.length, "contrato con recargo", "contratos con recargo")} por atraso en el pago</a></li>
          {/if}
          {#if datos.atrasados.length}
            <li><a href="#/contratos?f=atrasados">{plural(datos.atrasados.length, "contrato", "contratos")} con el material atrasado</a></li>
          {/if}
          {#if datos.sinImprimir.length}
            <li><a href="#/contratos?f=sin-imprimir">{plural(datos.sinImprimir.length, "contrato sin imprimir", "contratos sin imprimir")}</a></li>
          {/if}
          {#if datos.notasAtrasadas.length}
            <li><a href="#/notas?f=atrasadas">{plural(datos.notasAtrasadas.length, "nota", "notas")} con más de {almacen.estado.config.diasAlertaNota} días sin entregar</a></li>
          {/if}
        </ul>
      </section>
    {/if}
  </div>
</div>

<ContratoAnterior abierto={dialogoAnterior} alCerrar={() => (dialogoAnterior = false)} />

<style>
  .cabeza { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-lg); }
  .cifras { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-top: 1px solid var(--color-rule); border-bottom: 1px solid var(--color-rule); margin-bottom: var(--space-xl); }
  .cifra-bloque { display: grid; gap: var(--space-2xs); padding: var(--space-md) var(--space-lg); color: inherit; text-decoration: none; min-width: 0; }
  .cifra-bloque:first-child { padding-left: 0; }
  .cifra-bloque + .cifra-bloque { border-left: 1px solid var(--color-rule); }
  a.cifra-bloque { border-radius: 0; }
  @media (hover: hover) { a.cifra-bloque:hover .cifra-titulo { text-decoration: underline; } }
  .cifra-titulo { font-size: var(--text-sm); font-weight: 600; color: var(--color-ink-2); }
  .cifra { font-size: var(--text-2xl); font-weight: 700; line-height: 1.1; letter-spacing: var(--tracking-display); }
  .cifra-nota { font-size: var(--text-sm); color: var(--color-ink-2); }

  .columnas { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: var(--space-xl); align-items: start; }
  .agenda { display: grid; gap: var(--space-md); }
  .dias { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-lg); }
  .dia { font-size: var(--text-sm); font-weight: 700; color: var(--color-ink-2); margin-bottom: var(--space-xs); }
  .dia.hoy { color: var(--color-accent-strong); }
  .citas { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .cita { border-bottom: 1px solid var(--color-rule); display: grid; }
  .cita-boton { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr) auto; align-items: start; gap: var(--space-sm); width: 100%; padding: var(--space-sm) 0; border: 0; background: transparent; text-align: left; color: inherit; cursor: pointer; font: inherit; }
  @media (hover: hover) { .cita-boton:hover .cita-titulo { text-decoration: underline; } }
  .hora { font-size: var(--text-sm); color: var(--color-ink-2); padding-top: var(--space-3xs); }
  .cita-texto { display: grid; gap: var(--space-3xs); min-width: 0; }
  .cita-titulo { font-weight: 600; }
  .cita-detalle { font-size: var(--text-sm); color: var(--color-ink-2); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .lugar { justify-self: start; margin: calc(-1 * var(--space-xs)) 0 var(--space-xs) calc(4.5rem + var(--space-xs)); max-width: calc(100% - 4.5rem - var(--space-xs)); }
  .lugar span { overflow: hidden; text-overflow: ellipsis; }

  .lado { display: grid; gap: var(--space-xl); }
  .lado section { display: grid; gap: var(--space-sm); }
  .etapas { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .etapa { display: grid; grid-template-columns: 2.5rem minmax(0, 1fr) auto; align-items: center; gap: var(--space-sm); padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-rule); color: inherit; text-decoration: none; }
  .etapa :global(svg) { width: 18px; height: 18px; color: var(--color-ink-2); }
  @media (hover: hover) { .etapa:hover .etapa-nombre { text-decoration: underline; } }
  .etapa-num { font-size: var(--text-xl); font-weight: 700; }
  .etapa-texto { display: grid; min-width: 0; }
  .etapa-nombre { font-weight: 600; }
  .etapa-clientes { font-size: var(--text-sm); color: var(--color-ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pendientes { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .pendientes a { display: block; padding: var(--space-sm) var(--space-md); border-radius: var(--radius-control); background: var(--color-warn-weak); color: var(--color-warn); font-weight: 600; font-size: var(--text-sm); text-decoration: none; }
  @media (hover: hover) { .pendientes a:hover { text-decoration: underline; } }

  @media (max-width: 60rem) {
    .columnas { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 40rem) {
    .cabeza .acciones { width: 100%; }
    .cabeza .acciones .btn { flex: 1 1 auto; }
    .cifras { grid-template-columns: minmax(0, 1fr); }
    .cifra-bloque { padding: var(--space-sm) 0; }
    .cifra-bloque + .cifra-bloque { border-left: 0; border-top: 1px solid var(--color-rule); }
    .cifra { font-size: var(--text-xl); }
    .cita-boton { grid-template-columns: 3.75rem minmax(0, 1fr); }
    .cita-boton .estado { grid-column: 2; justify-self: start; }
    .lugar { margin-left: calc(3.75rem + var(--space-xs)); max-width: calc(100% - 3.75rem - var(--space-xs)); }
  }
</style>
