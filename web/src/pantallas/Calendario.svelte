<script lang="ts">
  import { almacen } from "../lib/datos/almacen.svelte";
  import { citasDe, type Cita, type TipoCita } from "../lib/dominio/agenda";
  import { dinero } from "../lib/dominio/dinero";
  import { urlMaps } from "../lib/dominio/enlaces";
  import { DIAS_CORTOS, fechaLarga, fechaLocalISO, nombreMes } from "../lib/dominio/fechas";
  import type { Sesion } from "../lib/dominio/tipos";
  import { abrirExterno } from "../lib/app/puente";
  import { cambiarQuery, ir, nav } from "../lib/ruta.svelte";
  import ContratoAnterior from "./contratos/ContratoAnterior.svelte";
  import SesionDialogo from "./SesionDialogo.svelte";
  import FechaOcupada from "./FechaOcupada.svelte";
  import { colaboracion, type OtroOcupado } from "../lib/datos/colaboracion.svelte";
  import { plural } from "../lib/dominio/texto";
  import Titulo from "../lib/ui/Titulo.svelte";
  import { TONO, claseTono } from "../lib/ui/tonos";
  import { IcoAnterior, IcoAnteriorContrato, IcoCalendario, IcoContratos, IcoDiaAprobado, IcoDiaOcupado, IcoLugar, IcoRentas, IcoSesion, IcoSiguiente } from "../lib/ui/iconos";

  const hoy = fechaLocalISO();
  const dia = $derived(nav.actual.query.dia || hoy);
  const mes = $derived(nav.actual.query.mes || dia.slice(0, 7));

  let sesionAbierta = $state(false);
  let sesionEditar = $state<Sesion | null>(null);
  let anteriorAbierto = $state(false);

  const citas = $derived.by(() => {
    void almacen.version;
    return citasDe(almacen.estado);
  });

  const celdas = $derived.by(() => {
    const [a, m] = mes.split("-").map(Number);
    const primero = new Date(a, m - 1, 1).getDay();
    const dias = new Date(a, m, 0).getDate();
    const porDia = new Map<string, Cita[]>();
    for (const c of citas) if (c.fecha.startsWith(mes)) porDia.set(c.fecha, [...(porDia.get(c.fecha) || []), c]);
    const r: ({ fecha: string; n: number; tipos: Set<TipoCita>; total: number } | null)[] = Array(primero).fill(null);
    for (let d = 1; d <= dias; d++) {
      const f = `${mes}-${String(d).padStart(2, "0")}`;
      const lista = porDia.get(f) || [];
      r.push({ fecha: f, n: d, tipos: new Set(lista.map((c) => c.tipo)), total: lista.length });
    }
    while (r.length % 7) r.push(null);
    return r;
  });

  const delDia = $derived(citas.filter((c) => c.fecha === dia));

  // Calendario compartido: días que tienen ocupados el administrador y los colaboradores
  const conCuenta = $derived(Boolean(almacen.cuenta));
  const soyColaborador = $derived(almacen.cuenta?.rol === "colaborador");
  const ocupados = $derived(conCuenta ? colaboracion.ocupadosDelMes(mes) : new Map<string, OtroOcupado[]>());
  const otrosDia = $derived(conCuenta ? colaboracion.otrosEn(dia) : []);
  const permisoDia = $derived(soyColaborador ? colaboracion.estadoFecha(dia) : "libre");
  let pedirPermiso = $state(false);

  function jefeOcupado(lista: OtroOcupado[] | undefined): boolean {
    return Boolean(soyColaborador && lista?.some((o) => o.rol === "admin" && o.e > 0));
  }

  function textoOtro(o: OtroOcupado): string {
    return [o.e ? plural(o.e, "evento", "eventos") : "", o.s ? plural(o.s, "sesión", "sesiones") : ""].filter(Boolean).join(" y ");
  }
  const delMes = $derived(citas.filter((c) => c.fecha.startsWith(mes)));

  function moverMes(delta: number) {
    const [a, m] = mes.split("-").map(Number);
    const d = new Date(a, m - 1 + delta, 1);
    const nuevo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    cambiarQuery({ mes: nuevo, dia: `${nuevo}-01` });
  }

  function elegir(f: string) {
    cambiarQuery({ dia: f, mes: f.slice(0, 7) });
  }

  function teclas(e: KeyboardEvent, f: string) {
    const salto: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(e.key in salto)) return;
    e.preventDefault();
    const d = new Date(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10)) + salto[e.key]);
    const nueva = fechaLocalISO(d);
    elegir(nueva);
    requestAnimationFrame(() => (document.querySelector(`[data-fecha="${nueva}"]`) as HTMLElement | null)?.focus());
  }

  function abrir(c: Cita) {
    if (c.tipo === "evento") ir(`/contratos/${c.id}`);
    else if (c.tipo === "renta") ir(`/rentas/${c.id}`);
    else {
      sesionEditar = c.sesion || null;
      sesionAbierta = true;
    }
  }

  const nombreTipo = { evento: "Evento", sesion: "Sesión", renta: "Renta" } as const;
  const tituloDia = $derived.by(() => {
    const t = fechaLarga(dia);
    return t.charAt(0).toUpperCase() + t.slice(1);
  });
</script>

<Titulo Ico={IcoCalendario} titulo="Calendario">
  {#snippet sub()}{delMes.length ? `${delMes.length} ${delMes.length === 1 ? "cita" : "citas"} en ${nombreMes(mes).split(" ")[0]}` : `Nada agendado en ${nombreMes(mes).split(" ")[0]}`}{/snippet}
  <div class="mes-nav">
    <button type="button" class="btn btn-icono btn-secundario" aria-label="Mes anterior" onclick={() => moverMes(-1)}><IcoAnterior /></button>
    <span class="mes" aria-live="polite">{nombreMes(mes)}</span>
    <button type="button" class="btn btn-icono btn-secundario" aria-label="Mes siguiente" onclick={() => moverMes(1)}><IcoSiguiente /></button>
    <button type="button" class="btn btn-suave" onclick={() => elegir(hoy)}>Hoy</button>
  </div>
</Titulo>

<div class="columnas">
  <section class="tarjeta mes-tarjeta" aria-label="Mes de {nombreMes(mes)}">
    <div class="rejilla-mes" role="grid" aria-label={nombreMes(mes)}>
      <div class="semana" role="row">
        {#each DIAS_CORTOS as d (d)}<span class="dia-semana" role="columnheader">{d}</span>{/each}
      </div>
      {#each Array(celdas.length / 7) as _, s (s)}
        <div class="semana" role="row">
          {#each celdas.slice(s * 7, s * 7 + 7) as c, i (i)}
            {#if c}
              <button
                type="button"
                role="gridcell"
                class="dia"
                class:hoy={c.fecha === hoy}
                aria-selected={c.fecha === dia}
                aria-label="{fechaLarga(c.fecha)}{c.total ? `, ${c.total} ${c.total === 1 ? 'cita' : 'citas'}` : ''}{ocupados.get(c.fecha) ? `, ocupado por ${ocupados.get(c.fecha)?.map((o) => o.nombre).join(' y ')}` : ''}"
                tabindex={c.fecha === dia ? 0 : -1}
                data-fecha={c.fecha}
                onclick={() => elegir(c.fecha)}
                onkeydown={(e) => teclas(e, c.fecha)}
              >
                <span class="num">{c.n}</span>
                {#if ocupados.get(c.fecha)}<span class="otro" class:jefe={jefeOcupado(ocupados.get(c.fecha))} aria-hidden="true"></span>{/if}
                {#if c.total}
                  <span class="marcas" aria-hidden="true">
                    {#if c.tipos.has("evento")}<span class="marca tono-turquesa"></span>{/if}
                    {#if c.tipos.has("sesion")}<span class="marca tono-violeta"></span>{/if}
                    {#if c.tipos.has("renta")}<span class="marca tono-azul"></span>{/if}
                  </span>
                {/if}
              </button>
            {:else}
              <span class="dia vacio-dia" role="gridcell" aria-hidden="true"></span>
            {/if}
          {/each}
        </div>
      {/each}
    </div>
    <p class="leyenda">
      <span class="chip punto tono-turquesa">Evento</span>
      <span class="chip punto tono-violeta">Sesión</span>
      <span class="chip punto tono-azul">Renta</span>
      {#if soyColaborador}
        <span class="chip punto tono-rosa">Ocupado por {colaboracion.nombreAdmin()}</span>
        <span class="chip punto tono-gris">Sesión u otro del equipo (no bloquea)</span>
      {:else if conCuenta}
        <span class="chip punto tono-gris">Ocupado por tu equipo</span>
      {/if}
    </p>
  </section>

  <section class="dia-panel" aria-labelledby="t-dia">
    <h2 id="t-dia">{tituloDia}</h2>
    {#if delDia.length === 0}
      <p class="tenue pequeno">Día libre.</p>
    {:else}
      <ul class="citas">
        {#each delDia as c (c.tipo + c.id)}
          <li class="tarjeta franja {claseTono(TONO[c.tipo])}">
            <button type="button" class="cita" onclick={() => abrir(c)}>
              <span class="cita-texto"><strong>{c.titulo}</strong><span class="tenue pequeno">{c.hora ? `${c.hora} hrs, ` : ""}{c.detalle}</span></span>
              <span class="cita-marcas">
                <span class="chip">{nombreTipo[c.tipo]}</span>
                {#if c.saldo > 0}<span class="chip tono-rosa num">Falta {dinero(c.saldo)}</span>{/if}
              </span>
            </button>
            {#if c.lugar || c.mapsUrl}
              <button type="button" class="btn btn-texto btn-chico" onclick={() => abrirExterno(urlMaps(c.mapsUrl, c.lugar))}><IcoLugar aria-hidden="true" />{c.lugar || "Ubicación"}</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if otrosDia.length}
      <ul class="citas">
        {#each otrosDia as o (o.uid)}
          {@const delJefe = soyColaborador && o.rol === "admin" && o.e > 0}
          <li class="tarjeta franja otro-dia {delJefe ? 'tono-rosa' : 'tono-gris'}">
            <span class="cita-texto">
              <strong>{o.nombre} tiene {textoOtro(o)}</strong>
              <span class="tenue pequeno">{o.rol === "admin" ? "Administrador" : "Colaborador"}: solo ves que el día está ocupado.</span>
            </span>
            {#if delJefe}
              {#if permisoDia === "aprobada"}
                <span class="chip tono-verde"><IcoDiaAprobado aria-hidden="true" />Te autorizó este día</span>
              {:else if permisoDia === "pendiente"}
                <span class="chip tono-ambar">Esperando su autorización</span>
              {:else}
                {#if permisoDia === "rechazada"}<span class="chip tono-rosa">No autorizó este día</span>{/if}
                <button type="button" class="btn btn-suave btn-chico tono-rosa pedir" onclick={() => (pedirPermiso = true)}><IcoDiaOcupado aria-hidden="true" />Pedir autorización</button>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <div class="agendar tarjeta">
      <p class="etiqueta">Agendar este día</p>
      <div class="opciones">
        <a class="btn btn-suave tono-turquesa" href="#/contratos/nuevo?fecha={dia}"><IcoContratos aria-hidden="true" />Nuevo contrato</a>
        <button type="button" class="btn btn-suave tono-violeta" onclick={() => { sesionEditar = null; sesionAbierta = true; }}><IcoSesion aria-hidden="true" />Sesión de fotos</button>
        <button type="button" class="btn btn-suave tono-turquesa" onclick={() => (anteriorAbierto = true)}><IcoAnteriorContrato aria-hidden="true" />Contrato anterior</button>
        <a class="btn btn-suave tono-azul" href="#/rentas/nueva?fecha={dia}"><IcoRentas aria-hidden="true" />Renta de equipo</a>
      </div>
    </div>

    {#if delMes.length}
      <h2 class="titulo-mes">Todo {nombreMes(mes).split(" ")[0]}</h2>
      <ul class="lista-mes">
        {#each delMes as c (c.tipo + c.id)}
          <li><button type="button" class={claseTono(TONO[c.tipo])} onclick={() => elegir(c.fecha)}><span class="num">{Number(c.fecha.slice(8))}</span><span class="chip punto">{nombreTipo[c.tipo]}</span><span class="mes-titulo">{c.titulo}</span></button></li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<SesionDialogo abierto={sesionAbierta} sesion={sesionEditar} fecha={dia} alCerrar={() => (sesionAbierta = false)} />
<ContratoAnterior abierto={anteriorAbierto} fecha={dia} alCerrar={() => (anteriorAbierto = false)} />
<FechaOcupada abierto={pedirPermiso} fecha={dia} estado={permisoDia} alCerrar={() => (pedirPermiso = false)} />

<style>
  .mes-nav { display: flex; align-items: center; gap: var(--space-xs); }
  .mes-nav .btn { flex: 0 0 auto; }
  .mes { min-width: 10rem; text-align: center; font-weight: 700; font-size: var(--text-lg); }
  .columnas { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: var(--space-lg); align-items: start; }
  .mes-tarjeta { padding: var(--space-md); }
  .rejilla-mes { display: grid; gap: var(--space-2xs); }
  .semana { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: var(--space-2xs); }
  .dia-semana { text-align: center; font-size: var(--text-xs); font-weight: 700; color: var(--color-ink-2); padding: var(--space-2xs) 0; text-transform: uppercase; letter-spacing: 0.04em; }
  .dia { aspect-ratio: 1 / 0.86; display: grid; align-content: center; justify-items: center; gap: var(--space-2xs); border: 2px solid transparent; border-radius: var(--radius-control); background: var(--color-paper); color: var(--color-ink); font: inherit; font-weight: 700; cursor: pointer; min-height: var(--hit); transition: background-color var(--dur-micro) var(--ease-out); }
  @media (hover: hover) { .dia:hover { background: var(--violeta-suave); } }
  .dia.hoy { border-color: var(--color-ink); }
  .dia[aria-selected="true"] { background: var(--violeta); color: var(--color-accent-ink); border-color: var(--violeta); }
  .dia[aria-selected="true"].hoy { border-color: var(--color-ink); }
  .vacio-dia { background: transparent; cursor: default; }
  .dia { position: relative; }
  .otro { position: absolute; top: 5px; right: 5px; width: 8px; height: 8px; border-radius: 50%; background: var(--gris); box-shadow: 0 0 0 2px var(--color-paper); }
  .otro.jefe { background: var(--rosa); }
  .dia[aria-selected="true"] .otro { box-shadow: 0 0 0 2px var(--violeta); }
  .citas li.otro-dia { display: grid; gap: var(--space-xs); justify-items: start; padding-top: var(--space-sm); padding-bottom: var(--space-sm); }
  .otro-dia .chip :global(svg) { width: 14px; height: 14px; }
  .marcas { display: flex; gap: 3px; }
  .marca { display: inline-block; width: 12px; height: 5px; border-radius: var(--radius-pill); background: var(--tono); }
  .dia[aria-selected="true"] .marca { background: var(--color-card); box-shadow: inset 0 0 0 1.5px var(--tono-fuerte); }
  .leyenda { display: flex; flex-wrap: wrap; gap: var(--space-xs); margin-top: var(--space-md); }
  .dia-panel { display: grid; gap: var(--space-md); }
  .citas { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .citas li { display: grid; padding: var(--space-xs) var(--space-sm) var(--space-xs) var(--space-md); }
  .cita { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-sm); align-items: start; padding: var(--space-2xs) 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .cita-texto { display: grid; }
  .cita-marcas { display: grid; justify-items: end; gap: var(--space-2xs); }
  @media (hover: hover) { .cita:hover strong { text-decoration: underline; } }
  .agendar { display: grid; gap: var(--space-sm); padding: var(--space-md); }
  .opciones { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-xs); }
  .opciones .btn { justify-content: flex-start; white-space: normal; text-align: left; line-height: 1.2; }
  .titulo-mes { margin-top: var(--space-sm); }
  .lista-mes { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3xs); }
  .lista-mes button { display: grid; grid-template-columns: 2rem auto minmax(0, 1fr); align-items: center; gap: var(--space-xs); width: 100%; min-height: 36px; padding: var(--space-2xs) var(--space-xs); border: 0; border-radius: var(--radius-control); background: transparent; color: inherit; font: inherit; font-size: var(--text-sm); text-align: left; cursor: pointer; }
  .lista-mes .num { font-weight: 800; color: var(--color-ink-2); }
  .mes-titulo { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media (hover: hover) { .lista-mes button:hover { background: var(--color-card); } }
  @media (max-width: 60rem) { .columnas { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .mes { min-width: 0; flex: 1; }
    .mes-nav { width: 100%; }
    .mes-tarjeta { padding: var(--space-xs); margin-inline: calc(-1 * var(--space-2xs)); }
    .dia { aspect-ratio: 1; }
    .marca { width: 8px; }
  }
</style>
