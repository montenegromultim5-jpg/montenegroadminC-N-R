<script lang="ts">
  import { almacen } from "../lib/datos/almacen.svelte";
  import { colaboracion } from "../lib/datos/colaboracion.svelte";
  import { seguridad } from "../lib/datos/seguridad.svelte";
  import { proximas, type Cita } from "../lib/dominio/agenda";
  import { cobrosPendientes, cobrosPorGrupo } from "../lib/dominio/cobros";
  import { ETAPAS, retraso } from "../lib/dominio/contratos";
  import { dinero } from "../lib/dominio/dinero";
  import { balance } from "../lib/dominio/finanzas";
  import { diasHasta, fechaLarga, fechaLocalISO, MESES } from "../lib/dominio/fechas";
  import { retrasoNota } from "../lib/dominio/notas";
  import { urlMaps } from "../lib/dominio/enlaces";
  import { plural } from "../lib/dominio/texto";
  import { abrirExterno } from "../lib/app/puente";
  import { ir } from "../lib/ruta.svelte";
  import { TONO, TONO_ETAPA, claseTono, type Tono } from "../lib/ui/tonos";
  import ContratoAnterior from "./contratos/ContratoAnterior.svelte";
  import SesionDialogo from "./SesionDialogo.svelte";
  import DeudaDialogo from "./DeudaDialogo.svelte";
  import {
    IcoAlerta, IcoAnteriorContrato, IcoCobrado, IcoCobros, IcoContratos, IcoImprimir, IcoLugar, IcoNotas, IcoPersonas, IcoReloj,
    IcoRentas, IcoSeguro, IcoSesion, IcoSiguiente, IcoCalendario,
  } from "../lib/ui/iconos";

  let dialogoAnterior = $state(false);
  let dialogoSesion = $state(false);
  let dialogoDeuda = $state(false);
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
    const atencion: { texto: string; href: string; tono: Tono; Ico: typeof IcoAlerta }[] = [];
    if (seguridad.abierta) atencion.push({ texto: "Tu base de Firebase está abierta: cualquiera con la dirección puede ver tus datos. Protégela con tu cuenta", href: "#/ajustes?seccion=cuentas", tono: "rosa", Ico: IcoSeguro });
    if (conRecargo.length) atencion.push({ texto: `${plural(conRecargo.length, "contrato con recargo", "contratos con recargo")} por atraso en el pago`, href: "#/cobros?f=contrato", tono: "rosa", Ico: IcoAlerta });
    if (atrasados.length) atencion.push({ texto: `${plural(atrasados.length, "contrato", "contratos")} con el material atrasado`, href: "#/contratos?f=atrasados", tono: "ambar", Ico: IcoReloj });
    if (sinImprimir.length) atencion.push({ texto: plural(sinImprimir.length, "contrato sin imprimir", "contratos sin imprimir"), href: "#/contratos?f=sin-imprimir", tono: "turquesa", Ico: IcoImprimir });
    const solicitudes = almacen.cuenta?.rol === "admin" ? colaboracion.pendientes() : [];
    if (solicitudes.length) atencion.push({ texto: `${plural(solicitudes.length, "solicitud", "solicitudes")} de autorización de tu equipo`, href: "#/?avisos=1", tono: "rosa", Ico: IcoCalendario });
    const g = cobrosPorGrupo(cobros);
    if (g.nota.total > 0) atencion.push({ texto: `${plural(g.nota.cuantos, "nota", "notas")} con saldo: falta cobrar ${dinero(g.nota.total)}`, href: "#/cobros?f=nota", tono: "naranja", Ico: IcoNotas });
    if (notasAtrasadas.length) atencion.push({ texto: `${plural(notasAtrasadas.length, "nota", "notas")} con más de ${e.config.diasAlertaNota} días sin entregar`, href: "#/notas?f=atrasadas", tono: "naranja", Ico: IcoNotas });
    return {
      dias: [...porDia.entries()],
      g,
      b, etapas, enProduccion: activos.length, atencion,
    };
  });

  $effect(() => {
    void almacen.nube.url;
    seguridad.revisar();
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
  const fechaDeHoy = (() => {
    const t = fechaLarga(hoy);
    return t.charAt(0).toUpperCase() + t.slice(1);
  })();
  const saludo = (() => {
    const h = new Date().getHours();
    return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
  })();
</script>

<header class="saludo">
  <p class="fecha-hoy">{fechaDeHoy}</p>
  <h1>{saludo}</h1>
</header>

<section class="rapidas" aria-labelledby="t-rapidas">
  <h2 id="t-rapidas" class="sr">Crear algo nuevo</h2>
  <a class="rapida tarjeta {claseTono(TONO.contrato)}" href="#/contratos/nuevo">
    <span class="insignia llena" aria-hidden="true"><IcoContratos /></span>
    <span>Nuevo contrato</span>
  </a>
  <a class="rapida tarjeta {claseTono(TONO.nota)}" href="#/notas/nueva">
    <span class="insignia llena" aria-hidden="true"><IcoNotas /></span>
    <span>Nueva nota</span>
  </a>
  <a class="rapida tarjeta {claseTono(TONO.renta)}" href="#/rentas/nueva">
    <span class="insignia llena" aria-hidden="true"><IcoRentas /></span>
    <span>Nueva renta</span>
  </a>
  <button type="button" class="rapida tarjeta {claseTono(TONO.sesion)}" onclick={() => (dialogoSesion = true)}>
    <span class="insignia llena" aria-hidden="true"><IcoSesion /></span>
    <span>Sesión de fotos</span>
  </button>
  <button type="button" class="rapida tarjeta {claseTono(TONO.deuda)}" onclick={() => (dialogoDeuda = true)}>
    <span class="insignia llena" aria-hidden="true"><IcoCobros /></span>
    <span>Anotar deuda</span>
  </button>
  <button type="button" class="rapida tarjeta {claseTono(TONO.contrato)}" onclick={() => (dialogoAnterior = true)}>
    <span class="insignia" aria-hidden="true"><IcoAnteriorContrato /></span>
    <span>Contrato anterior</span>
  </button>
</section>

<section class="cifras" aria-label="Resumen de dinero">
  <a class="cifra-tarjeta tarjeta {claseTono(TONO.contrato)} deben" href="#/cobros?f=contrato">
    <span class="cifra-cabeza"><span class="insignia chica" aria-hidden="true"><IcoContratos /></span>Eventos te deben</span>
    <span class="cifra num" class:debe={datos.g.contrato.total > 0}>{dinero(datos.g.contrato.total)}</span>
    <span class="cifra-nota">{datos.g.contrato.cuantos ? plural(datos.g.contrato.cuantos, "contrato con saldo", "contratos con saldo") : "Todos tus eventos están pagados"}</span>
  </a>
  <a class="cifra-tarjeta tarjeta {claseTono(TONO.deuda)} deben" href="#/cobros?f=deuda">
    <span class="cifra-cabeza"><span class="insignia chica" aria-hidden="true"><IcoPersonas /></span>Personas te deben</span>
    <span class="cifra num" class:debe={datos.g.deuda.total > 0}>{dinero(datos.g.deuda.total)}</span>
    <span class="cifra-nota">{datos.g.deuda.cuantos ? plural(datos.g.deuda.cuantos, "persona", "personas") : "Nadie te debe"}{datos.b.cobradoPersonas > 0 ? `, te pagaron ${dinero(datos.b.cobradoPersonas)} este mes` : ""}</span>
  </a>
  <a class="cifra-tarjeta tarjeta {claseTono(TONO.pago)}" href="#/cobros?f=contrato">
    <span class="cifra-cabeza"><span class="insignia chica" aria-hidden="true"><IcoCobrado /></span>Cobrado en {nombreDelMes}</span>
    <span class="cifra num pagado-ok">{dinero(datos.b.cobradoEventos + datos.b.cobradoNotas)}</span>
    <span class="cifra-nota">{datos.b.cobradoNotas > 0 ? `Eventos ${dinero(datos.b.cobradoEventos)} y notas ${dinero(datos.b.cobradoNotas)}` : "Pagos de tus eventos este mes"}</span>
  </a>
  <a class="cifra-tarjeta tarjeta {claseTono(TONO.contrato)}" href="#/contratos?mes={mes}">
    <span class="cifra-cabeza"><span class="insignia chica" aria-hidden="true"><IcoContratos /></span>Contratos de {nombreDelMes}</span>
    <span class="cifra num">{dinero(datos.b.bruto)}</span>
    <span class="cifra-nota">{plural(datos.b.eventos, "evento", "eventos")}, te quedan {dinero(datos.b.neto)} libres</span>
  </a>
</section>

{#if datos.atencion.length}
  <section class="atencion" aria-labelledby="t-atencion">
    <h2 id="t-atencion">Necesita tu atención</h2>
    <ul>
      {#each datos.atencion as a (a.href)}
        <li>
          <a class="aviso-fila tarjeta {claseTono(a.tono)}" href={a.href}>
            <span class="insignia chica llena" aria-hidden="true"><a.Ico /></span>
            <span class="aviso-texto">{a.texto}</span>
            <IcoSiguiente aria-hidden="true" />
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<div class="columnas">
  <section class="agenda" aria-labelledby="t-agenda">
    <div class="encabezado-seccion">
      <h2 id="t-agenda">Próximos 14 días</h2>
      <a class="btn btn-texto tono-violeta" href="#/calendario">Ver calendario</a>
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
                <li class="cita tarjeta franja {claseTono(TONO[c.tipo])}">
                  <button type="button" class="cita-boton" onclick={() => abrirCita(c)}>
                    <span class="hora num">{c.hora || "Todo el día"}</span>
                    <span class="cita-texto">
                      <span class="cita-titulo">{c.titulo}</span>
                      <span class="cita-detalle">{c.detalle}</span>
                    </span>
                    <span class="cita-marcas">
                      <span class="chip">{nombreTipo[c.tipo]}</span>
                      {#if c.saldo > 0}<span class="chip tono-rosa num">Falta {dinero(c.saldo)}</span>{/if}
                    </span>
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

  <section class="produccion tarjeta" aria-labelledby="t-produccion">
    <div class="encabezado-seccion">
      <h2 id="t-produccion">Producción</h2>
      <a class="btn btn-texto" href="#/contratos?f=activos">Ver todo</a>
    </div>
    <p class="tenue pequeno">{datos.enProduccion ? `${plural(datos.enProduccion, "contrato", "contratos")} sin entregar` : "Todo está entregado."}</p>
    {#if datos.enProduccion}
      <div class="pila" aria-hidden="true">
        {#each datos.etapas as et (et.id)}
          {#if et.contratos.length}<span class={claseTono(TONO_ETAPA[et.id])} style:flex-grow={et.contratos.length}></span>{/if}
        {/each}
      </div>
    {/if}
    <ul class="etapas">
      {#each datos.etapas as et (et.id)}
        <li>
          <a class="etapa {claseTono(TONO_ETAPA[et.id])}" href="#/contratos?etapa={et.id}">
            <span class="insignia chica num" class:llena={et.contratos.length > 0}>{et.contratos.length}</span>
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
</div>

<ContratoAnterior abierto={dialogoAnterior} alCerrar={() => (dialogoAnterior = false)} />
<SesionDialogo abierto={dialogoSesion} fecha={hoy} alCerrar={() => (dialogoSesion = false)} />
<DeudaDialogo abierto={dialogoDeuda} alCerrar={() => (dialogoDeuda = false)} />

<style>
  .saludo { display: grid; gap: var(--space-3xs); margin-bottom: var(--space-lg); }
  .fecha-hoy { font-size: var(--text-sm); font-weight: 600; color: var(--color-ink-2); }

  /* Acciones rápidas: un botón grande de color por cada cosa que se puede crear */
  .rapidas { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--space-sm); margin-bottom: var(--space-lg); }
  .rapida { display: grid; justify-items: start; align-content: start; gap: var(--space-sm); padding: var(--space-md); font-weight: 700; font-size: var(--text-sm); line-height: 1.25; color: var(--color-ink); }
  button.rapida { width: 100%; }

  /* Cifras de dinero */
  .cifras { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-sm); margin-bottom: var(--space-lg); }
  .cifra-tarjeta { display: grid; gap: var(--space-2xs); padding: var(--space-md); min-width: 0; }
  .cifra-cabeza { display: flex; align-items: center; gap: var(--space-xs); font-size: var(--text-sm); font-weight: 600; color: var(--color-ink-2); }
  .cifra { font-size: var(--text-2xl); font-weight: 800; line-height: 1.1; letter-spacing: var(--tracking-display); margin-top: var(--space-2xs); }
  .cifra-nota { font-size: var(--text-sm); color: var(--color-ink-2); }
  .deben { background: linear-gradient(135deg, var(--color-card) 55%, var(--tono-suave)); }

  /* Avisos */
  .atencion { display: grid; gap: var(--space-sm); margin-bottom: var(--space-lg); }
  .atencion ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: var(--space-xs); }
  .aviso-fila { display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-sm) var(--space-sm) var(--space-sm) var(--space-sm); background: var(--tono-suave); border-color: transparent; box-shadow: none; }
  .aviso-texto { flex: 1; font-weight: 600; font-size: var(--text-sm); color: var(--color-ink); }
  .aviso-fila > :global(svg) { width: 18px; height: 18px; color: var(--tono-fuerte); flex-shrink: 0; }

  /* Agenda y producción */
  .columnas { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: var(--space-lg); align-items: start; }
  .agenda { display: grid; gap: var(--space-md); }
  .dias { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-lg); }
  .dia { font-size: var(--text-sm); font-weight: 700; color: var(--color-ink-2); margin-bottom: var(--space-xs); }
  .dia.hoy { display: inline-block; padding: var(--space-3xs) var(--space-sm); border-radius: var(--radius-pill); background: var(--color-ink); color: var(--color-card); }
  .citas { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .cita { display: grid; }
  .cita-boton { display: grid; grid-template-columns: 4.25rem minmax(0, 1fr) auto; align-items: start; gap: var(--space-sm); width: 100%; padding: var(--space-sm) var(--space-md) var(--space-sm) var(--space-lg); border: 0; background: transparent; text-align: left; color: inherit; cursor: pointer; font: inherit; border-radius: var(--radius-card); }
  @media (hover: hover) { .cita-boton:hover .cita-titulo { text-decoration: underline; } }
  .hora { font-size: var(--text-sm); font-weight: 700; color: var(--tono-fuerte); padding-top: var(--space-3xs); }
  .cita-texto { display: grid; gap: var(--space-3xs); min-width: 0; }
  .cita-titulo { font-weight: 700; }
  .cita-detalle { font-size: var(--text-sm); color: var(--color-ink-2); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .cita-marcas { display: grid; justify-items: end; gap: var(--space-2xs); }
  .lugar { justify-self: start; margin: calc(-1 * var(--space-sm)) 0 var(--space-xs) calc(4.25rem + var(--space-lg)); max-width: calc(100% - 4.25rem - var(--space-xl)); }
  .lugar span { overflow: hidden; text-overflow: ellipsis; }

  .produccion { display: grid; gap: var(--space-sm); padding: var(--space-md); }
  .pila { display: flex; height: 10px; border-radius: var(--radius-pill); overflow: hidden; gap: 2px; }
  .pila span { background: var(--tono); min-width: 6px; }
  .etapas { list-style: none; margin: 0; padding: 0; display: grid; }
  .etapa { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--space-sm); padding: var(--space-xs) var(--space-2xs); border-radius: var(--radius-control); color: inherit; text-decoration: none; }
  .etapa .insignia { font-weight: 800; font-size: var(--text-md); }
  .etapa > :global(svg) { width: 18px; height: 18px; color: var(--color-muted); }
  @media (hover: hover) { .etapa:hover { background: var(--color-paper); } }
  .etapa-texto { display: grid; min-width: 0; }
  .etapa-nombre { font-weight: 700; }
  .etapa-clientes { font-size: var(--text-sm); color: var(--color-ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  @media (max-width: 75rem) {
    .rapidas { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @media (max-width: 70rem) and (min-width: 60.01rem) {
    .cifras { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 60rem) {
    .columnas { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 40rem) {
    .saludo { margin-bottom: var(--space-md); }
    .rapidas { gap: var(--space-xs); }
    .rapida { padding: var(--space-sm); gap: var(--space-xs); font-size: 0.8125rem; }
    .cifras { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-xs); }
    .cifra-tarjeta { padding: var(--space-sm); }
    .cifra { font-size: var(--text-lg); }
    .deben .cifra { font-size: var(--text-xl); }
    .cifra-cabeza { font-size: var(--text-xs); }
    .cifra-nota { font-size: var(--text-xs); }
    .cita-boton { grid-template-columns: 3.5rem minmax(0, 1fr); padding: var(--space-sm) var(--space-sm) var(--space-sm) var(--space-md); }
    .cita-marcas { grid-column: 2; justify-items: start; display: flex; flex-wrap: wrap; }
    .lugar { margin-left: calc(3.5rem + var(--space-md)); max-width: calc(100% - 3.5rem - var(--space-lg)); }
  }
</style>
