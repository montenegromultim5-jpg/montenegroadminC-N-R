<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { cambiarEstadoNota } from "../../lib/datos/acciones";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { fechaMini } from "../../lib/dominio/fechas";
  import { ESTADOS_NOTA, retrasoNota } from "../../lib/dominio/notas";
  import { normalizar, plural } from "../../lib/dominio/texto";
  import type { EstadoNota } from "../../lib/dominio/tipos";
  import { cambiarQuery, ir, nav } from "../../lib/ruta.svelte";
  import EditorNota from "./EditorNota.svelte";
  import { IcoAgregar, IcoPrioridad } from "../../lib/ui/iconos";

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
  <header class="cabeza">
    <h1>Notas de venta</h1>
    <a class="btn btn-primario" href="#/notas/nueva"><IcoAgregar aria-hidden="true" />Nueva nota</a>
  </header>
  <div class="herramientas">
    <label class="sr" for="buscar-notas">Buscar notas</label>
    <input id="buscar-notas" class="entrada" type="search" placeholder="Folio, cliente o producto" bind:value={busqueda} />
    <div class="segmentado" role="group" aria-label="Filtrar notas">
      {#each FILTROS as f (f.id)}<button type="button" aria-pressed={filtro === f.id} onclick={() => cambiarQuery({ f: f.id })}>{f.nombre}</button>{/each}
    </div>
  </div>
  <p class="tenue pequeno conteo">{plural(lista.length, "nota", "notas")}</p>
  {#if lista.length === 0}
    <div class="vacio">
      <strong>{almacen.estado.notasGuardadas.length ? "Ninguna nota en esta vista." : "Todavía no hay notas guardadas."}</strong>
      <span>Las notas se guardan solas al imprimirlas, con su folio.</span>
      <a class="btn btn-secundario" href="#/notas/nueva">Hacer una nota</a>
    </div>
  {:else}
    <table class="tabla tabla-notas">
      <thead><tr><th>Folio</th><th>Cliente</th><th class="num">Total</th><th class="num">Resta</th><th>Estado</th></tr></thead>
      <tbody>
        {#each lista as n (n.id)}
          {@const resta = Math.max(0, num(n.total) - num(n.anticipo))}
          {@const r = retrasoNota(n, almacen.estado.config)}
          <tr class="fila-enlace" onclick={() => ir(`/notas/${n.id}`)}>
            <td><a href="#/notas/{n.id}" class="folio num" onclick={(e) => e.stopPropagation()}>{n.folio}</a><span class="tenue mini">{fechaMini(n.fecha)}</span></td>
            <td>
              <span class="cliente">{n.cliente}</span>
              <span class="tenue mini">{n.items.map((i) => i.desc).slice(0, 2).join(", ")}{n.items.length > 2 ? "…" : ""}</span>
              {#if n.prioridad === "alta" || r.atrasada}
                <span class="marcas">
                  {#if n.prioridad === "alta"}<span class="estado estado-error"><IcoPrioridad aria-hidden="true" />Prioridad</span>{/if}
                  {#if r.atrasada}<span class="estado estado-aviso">{r.dias} días</span>{/if}
                </span>
              {/if}
            </td>
            <td class="num">{dinero(n.total)}</td>
            <td class="num">{#if resta > 0}<strong>{dinero(resta)}</strong>{:else}<span class="estado estado-ok">Pagada</span>{/if}</td>
            <td onclick={(e) => e.stopPropagation()}>
              <label class="sr" for="estado-{n.id}">Estado de la nota {n.folio}</label>
              <select id="estado-{n.id}" class="entrada entrada-chica" value={n.estado || "pendiente"} onchange={(e) => cambiarEstadoNota(n.id, (e.currentTarget as HTMLSelectElement).value as EstadoNota)}>
                {#each ESTADOS_NOTA as s (s.id)}<option value={s.id}>{s.nombre}</option>{/each}
              </select>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
{/if}

<style>
  .cabeza { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-md); margin-bottom: var(--space-lg); }
  .herramientas { display: grid; gap: var(--space-sm); }
  .herramientas .entrada { max-width: 28rem; }
  .conteo { margin: var(--space-sm) 0; }
  .tabla-notas td { vertical-align: middle; }
  .tabla-notas td > span, .folio { display: block; }
  .folio { font-weight: 700; color: var(--color-ink); text-decoration: none; }
  .cliente { font-weight: 600; }
  .marcas { display: flex; gap: var(--space-2xs); margin-top: var(--space-2xs); }
  .tabla-notas select { width: auto; min-width: 9.5rem; }
  @media (max-width: 40rem) {
    .tabla-notas thead { display: none; }
    .tabla-notas, .tabla-notas tbody, .tabla-notas td { display: block; }
    .tabla-notas tr { display: grid; grid-template-columns: 3.5rem minmax(0, 1fr) auto; gap: var(--space-2xs) var(--space-sm); padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-rule); }
    .tabla-notas td { padding: 0; border: 0; }
    .tabla-notas td:nth-child(1) { grid-row: 1 / span 2; }
    .tabla-notas td:nth-child(2) { grid-column: 2; grid-row: 1; }
    .tabla-notas td:nth-child(3) { display: none; }
    .tabla-notas td:nth-child(4) { grid-column: 3; grid-row: 1; }
    .tabla-notas td:nth-child(5) { grid-column: 2 / -1; grid-row: 2; }
  }
</style>
