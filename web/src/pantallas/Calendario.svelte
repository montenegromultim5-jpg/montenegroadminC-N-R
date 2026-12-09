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
  import { IcoAnterior, IcoLugar, IcoSiguiente } from "../lib/ui/iconos";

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

<header class="cabeza">
  <h1>Calendario</h1>
  <div class="mes-nav">
    <button type="button" class="btn btn-icono btn-secundario" aria-label="Mes anterior" onclick={() => moverMes(-1)}><IcoAnterior /></button>
    <span class="mes" aria-live="polite">{nombreMes(mes)}</span>
    <button type="button" class="btn btn-icono btn-secundario" aria-label="Mes siguiente" onclick={() => moverMes(1)}><IcoSiguiente /></button>
    <button type="button" class="btn btn-texto" onclick={() => elegir(hoy)}>Hoy</button>
  </div>
</header>

<div class="columnas">
  <section aria-label="Mes de {nombreMes(mes)}">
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
                aria-label="{fechaLarga(c.fecha)}{c.total ? `, ${c.total} ${c.total === 1 ? 'cita' : 'citas'}` : ''}"
                tabindex={c.fecha === dia ? 0 : -1}
                data-fecha={c.fecha}
                onclick={() => elegir(c.fecha)}
                onkeydown={(e) => teclas(e, c.fecha)}
              >
                <span class="num">{c.n}</span>
                {#if c.total}
                  <span class="marcas" aria-hidden="true">
                    {#if c.tipos.has("evento")}<span class="marca evento"></span>{/if}
                    {#if c.tipos.has("sesion")}<span class="marca sesion"></span>{/if}
                    {#if c.tipos.has("renta")}<span class="marca renta"></span>{/if}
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
    <p class="leyenda pequeno tenue">
      <span><span class="marca evento"></span>Evento</span>
      <span><span class="marca sesion"></span>Sesión</span>
      <span><span class="marca renta"></span>Renta</span>
    </p>
  </section>

  <section class="dia-panel" aria-labelledby="t-dia">
    <h2 id="t-dia">{tituloDia}</h2>
    {#if delDia.length === 0}
      <p class="tenue pequeno">Día libre.</p>
    {:else}
      <ul class="citas">
        {#each delDia as c (c.tipo + c.id)}
          <li>
            <button type="button" class="cita" onclick={() => abrir(c)}>
              <span class="estado" class:estado-marca={c.tipo === "evento"} class:estado-ok={c.tipo === "sesion"} class:estado-aviso={c.tipo === "renta"}>{nombreTipo[c.tipo]}</span>
              <span class="cita-texto"><strong>{c.titulo}</strong><span class="tenue pequeno">{c.hora ? `${c.hora} hrs, ` : ""}{c.detalle}</span></span>
              {#if c.saldo > 0}<span class="estado estado-aviso num">Falta {dinero(c.saldo)}</span>{/if}
            </button>
            {#if c.lugar || c.mapsUrl}
              <button type="button" class="btn btn-texto btn-chico" onclick={() => abrirExterno(urlMaps(c.mapsUrl, c.lugar))}><IcoLugar aria-hidden="true" />{c.lugar || "Ubicación"}</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <div class="agendar">
      <p class="etiqueta">Agendar este día</p>
      <div class="acciones">
        <a class="btn btn-secundario btn-chico" href="#/contratos/nuevo?fecha={dia}">Nuevo contrato</a>
        <button type="button" class="btn btn-secundario btn-chico" onclick={() => { sesionEditar = null; sesionAbierta = true; }}>Sesión de fotos</button>
        <button type="button" class="btn btn-secundario btn-chico" onclick={() => (anteriorAbierto = true)}>Contrato anterior</button>
        <a class="btn btn-secundario btn-chico" href="#/rentas/nueva?fecha={dia}">Renta de equipo</a>
      </div>
    </div>

    {#if delMes.length}
      <h2 class="titulo-mes">Todo {nombreMes(mes).split(" ")[0]}</h2>
      <ul class="lista-mes">
        {#each delMes as c (c.tipo + c.id)}
          <li><button type="button" onclick={() => elegir(c.fecha)}><span class="num">{Number(c.fecha.slice(8))}</span><span>{nombreTipo[c.tipo]}: {c.titulo}</span></button></li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<SesionDialogo abierto={sesionAbierta} sesion={sesionEditar} fecha={dia} alCerrar={() => (sesionAbierta = false)} />
<ContratoAnterior abierto={anteriorAbierto} fecha={dia} alCerrar={() => (anteriorAbierto = false)} />

<style>
  .cabeza { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-md); margin-bottom: var(--space-lg); }
  .mes-nav { display: flex; align-items: center; gap: var(--space-xs); }
  .mes { min-width: 10rem; text-align: center; font-weight: 700; font-size: var(--text-lg); }
  .columnas { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: var(--space-xl); align-items: start; }
  .rejilla-mes { display: grid; gap: var(--space-2xs); }
  .semana { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: var(--space-2xs); }
  .dia-semana { text-align: center; font-size: var(--text-xs); font-weight: 600; color: var(--color-ink-2); padding: var(--space-2xs) 0; }
  .dia { aspect-ratio: 1 / 0.86; display: grid; align-content: center; justify-items: center; gap: var(--space-2xs); border: 1px solid transparent; border-radius: var(--radius-control); background: var(--color-paper-2); color: var(--color-ink); font: inherit; font-weight: 600; cursor: pointer; min-height: var(--hit); }
  @media (hover: hover) { .dia:hover { background: var(--color-paper-3); } }
  .dia.hoy { border-color: var(--color-ink); }
  .dia[aria-selected="true"] { background: var(--color-accent-weak); border-color: var(--color-accent-strong); }
  .vacio-dia { background: transparent; cursor: default; }
  .marcas { display: flex; gap: var(--space-3xs); }
  .marca { display: inline-block; width: 8px; height: 8px; border-radius: 50%; }
  .marca.evento { background: var(--color-accent-strong); }
  .marca.sesion { background: var(--color-success); border-radius: 2px; }
  .marca.renta { background: var(--color-warn); transform: rotate(45deg); border-radius: 1px; }
  .leyenda { display: flex; gap: var(--space-md); margin-top: var(--space-sm); }
  .leyenda > span { display: inline-flex; align-items: center; gap: var(--space-2xs); }
  .dia-panel { display: grid; gap: var(--space-md); }
  .citas { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .citas li { border-bottom: 1px solid var(--color-rule); padding: var(--space-xs) 0; display: grid; }
  .cita { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-sm); align-items: start; padding: var(--space-2xs) 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .cita-texto { display: grid; }
  @media (hover: hover) { .cita:hover strong { text-decoration: underline; } }
  .agendar { display: grid; gap: var(--space-xs); padding: var(--space-md); background: var(--color-paper-2); border-radius: var(--radius-card); }
  .titulo-mes { margin-top: var(--space-sm); }
  .lista-mes { list-style: none; margin: 0; padding: 0; display: grid; }
  .lista-mes button { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: var(--space-xs); width: 100%; padding: var(--space-2xs) 0; border: 0; background: transparent; color: inherit; font: inherit; font-size: var(--text-sm); text-align: left; cursor: pointer; }
  .lista-mes span:first-child { color: var(--color-ink-2); }
  @media (hover: hover) { .lista-mes button:hover span:last-child { text-decoration: underline; } }
  @media (max-width: 60rem) { .columnas { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 40rem) {
    .mes { min-width: 0; flex: 1; }
    .mes-nav { width: 100%; }
    .dia { aspect-ratio: 1; }
  }
</style>
