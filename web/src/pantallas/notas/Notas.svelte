<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { cambiarEstadoNota } from "../../lib/datos/acciones";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { fechaMini } from "../../lib/dominio/fechas";
  import { ESTADOS_NOTA, retrasoNota } from "../../lib/dominio/notas";
  import { normalizar, plural } from "../../lib/dominio/texto";
  import type { EstadoNota } from "../../lib/dominio/tipos";
  import { cambiarQuery, nav } from "../../lib/ruta.svelte";
  import EditorNota from "./EditorNota.svelte";
  import Titulo from "../../lib/ui/Titulo.svelte";
  import { TONO_ESTADO_NOTA, avance, claseTono } from "../../lib/ui/tonos";
  import { IcoAgregar, IcoBuscar, IcoNotas, IcoPrioridad, IcoReloj } from "../../lib/ui/iconos";

  const id = $derived(nav.actual.partes[1] ?? "");
  const FILTROS = [
    { id: "pendientes", nombre: "Por entregar" },
    { id: "listas", nombre: "Listas" },
    { id: "con-saldo", nombre: "Con saldo" },
    { id: "atrasadas", nombre: "Atrasadas" },
    { id: "entregadas", nombre: "Entregadas" },
    { id: "todas", nombre: "Todas" },
  ];
  const filtro = $derived(nav.actual.query.f || "pendientes");
  let busqueda = $state("");

  const lista = $derived.by(() => {
    void almacen.version;
    const e = almacen.estado;
    const q = normalizar(busqueda);
    return e.notasGuardadas.filter((n) => {
      const est = n.estado || "pendiente";
      const ok =
        filtro === "pendientes" ? est !== "entregado"
        : filtro === "listas" ? est === "listo"
        : filtro === "con-saldo" ? num(n.total) - num(n.anticipo) > 0
        : filtro === "atrasadas" ? retrasoNota(n, e.config).atrasada
        : filtro === "entregadas" ? est === "entregado"
        : true;
      return ok && (!q || normalizar([n.folio, n.cliente, n.telefono, n.direccion, n.fecha, ...n.items.map((i) => i.desc)].join(" ")).includes(q));
    });
  });
</script>

{#if id}
  {#key id + (nav.actual.query.renta || "")}
    <EditorNota id={id === "nueva" ? "" : id} rentaId={nav.actual.query.renta || ""} />
  {/key}
{:else}
  <Titulo Ico={IcoNotas} titulo="Notas de venta">
    {#snippet sub()}{plural(lista.length, "nota", "notas")} en esta vista{/snippet}
    <a class="btn btn-primario" href="#/notas/nueva"><IcoAgregar aria-hidden="true" />Nueva nota</a>
  </Titulo>
  <div class="herramientas">
    <div class="buscar">
      <IcoBuscar aria-hidden="true" />
      <label class="sr" for="buscar-notas">Buscar notas</label>
      <input id="buscar-notas" class="entrada" type="search" placeholder="Folio, cliente o producto" bind:value={busqueda} />
    </div>
    <div class="segmentado" role="group" aria-label="Filtrar notas">
      {#each FILTROS as f (f.id)}<button type="button" aria-pressed={filtro === f.id} onclick={() => cambiarQuery({ f: f.id })}>{f.nombre}</button>{/each}
    </div>
  </div>
  {#if lista.length === 0}
    <div class="vacio">
      <strong>{almacen.estado.notasGuardadas.length ? "Ninguna nota en esta vista." : "Todavía no hay notas guardadas."}</strong>
      <span>Las notas se guardan solas al imprimirlas, con su folio.</span>
      <a class="btn btn-secundario" href="#/notas/nueva">Hacer una nota</a>
    </div>
  {:else}
    <ul class="notas">
      {#each lista as n (n.id)}
        {@const resta = Math.max(0, num(n.total) - num(n.anticipo))}
        {@const r = retrasoNota(n, almacen.estado.config)}
        {@const est = n.estado || "pendiente"}
        <li class="nota tarjeta">
          <a class="nota-enlace" href="#/notas/{n.id}">
            <span class="folio-bloque"><span class="mini">Folio</span><span class="folio num">{n.folio}</span></span>
            <span class="info">
              <span class="cliente">{n.cliente || "Sin nombre"}</span>
              <span class="productos">{n.items.map((i) => i.desc).slice(0, 2).join(", ")}{n.items.length > 2 ? "…" : ""}</span>
              <span class="tenue mini">{fechaMini(n.fecha)}</span>
            </span>
            <span class="monto">
              {#if resta > 0}<span class="debe num">{dinero(resta)}</span><span class="mini tenue">resta</span>{:else}<span class="chip tono-verde">Pagada</span>{/if}
            </span>
          </a>
          <div class="pie">
            <label class="sr" for="estado-{n.id}">Estado de la nota {n.folio}</label>
            <select id="estado-{n.id}" class="estado-nota {claseTono(TONO_ESTADO_NOTA[est])}" value={est} onchange={(e) => cambiarEstadoNota(n.id, (e.currentTarget as HTMLSelectElement).value as EstadoNota)}>
              {#each ESTADOS_NOTA as s (s.id)}<option value={s.id}>{s.nombre}</option>{/each}
            </select>
            {#if n.prioridad === "alta"}<span class="chip tono-rosa"><IcoPrioridad aria-hidden="true" />Prioridad</span>{/if}
            {#if r.atrasada}<span class="chip tono-ambar"><IcoReloj aria-hidden="true" />{r.dias} días</span>{/if}
            <span class="progreso" style:--avance={avance(num(n.anticipo), num(n.total))} title="Pagó {dinero(n.anticipo)} de {dinero(n.total)}"><span></span></span>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .herramientas { display: grid; gap: var(--space-sm); margin-bottom: var(--space-md); }
  .buscar { position: relative; max-width: 28rem; }
  .buscar :global(svg) { position: absolute; left: var(--space-sm); top: 50%; transform: translateY(-50%); width: 18px; height: 18px; color: var(--color-ink-2); pointer-events: none; }
  .buscar .entrada { padding-left: var(--space-xl); }
  .notas { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr)); gap: var(--space-sm); }
  .nota { display: grid; overflow: hidden; }
  .nota-enlace { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-md); align-items: center; padding: var(--space-md) var(--space-md) var(--space-sm); color: inherit; text-decoration: none; }
  @media (hover: hover) { .nota-enlace:hover .cliente { text-decoration: underline; } }
  .folio-bloque { display: grid; justify-items: center; align-content: center; min-width: 56px; height: 56px; padding: 0 var(--space-xs); border-radius: 12px; background: var(--naranja-suave); color: var(--naranja-fuerte); line-height: 1.1; }
  .folio { font-weight: 800; font-size: var(--text-md); }
  .info { display: grid; gap: var(--space-3xs); min-width: 0; }
  .cliente { font-weight: 700; }
  .productos { font-size: var(--text-sm); color: var(--color-ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .monto { display: grid; justify-items: end; font-size: var(--text-lg); font-weight: 800; }
  .pie { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); padding: var(--space-xs) var(--space-md) var(--space-sm); border-top: 1px solid var(--color-line); }
  .pie .progreso { flex: 1 1 4rem; min-width: 4rem; }
  .estado-nota { appearance: none; min-height: 36px; padding: 0 var(--space-xl) 0 var(--space-sm); border: 0; border-radius: var(--radius-pill); background-color: var(--tono-suave); color: var(--tono-fuerte); font: inherit; font-size: var(--text-xs); font-weight: 700; cursor: pointer; background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%); background-position: calc(100% - 15px) 50%, calc(100% - 10px) 50%; background-size: 5px 5px, 5px 5px; background-repeat: no-repeat; position: relative; }
  .estado-nota:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  @media (max-width: 40rem) {
    .nota-enlace { gap: var(--space-sm); padding: var(--space-sm) var(--space-sm) var(--space-xs); }
    .pie { padding: var(--space-xs) var(--space-sm); }
  }
</style>
