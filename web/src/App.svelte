<script lang="ts">
  import { onMount } from "svelte";
  import logo from "./assets/logo-montenegro.png";
  import simbolo from "./assets/simbolo-montenegro.png";
  import { almacen } from "./lib/datos/almacen.svelte";
  import { avisos as avisosDeCitas } from "./lib/dominio/agenda";
  import { nav, ir } from "./lib/ruta.svelte";
  import { avisos } from "./lib/ui/avisos.svelte";
  import { colorBarras } from "./lib/app/puente";
  import { revisarAvisosDelSistema } from "./lib/app/recordatorios";
  import PanelAvisos from "./pantallas/PanelAvisos.svelte";
  import Inicio from "./pantallas/Inicio.svelte";
  import Contratos from "./pantallas/contratos/Contratos.svelte";
  import Cobros from "./pantallas/Cobros.svelte";
  import Calendario from "./pantallas/Calendario.svelte";
  import Notas from "./pantallas/notas/Notas.svelte";
  import Rentas from "./pantallas/Rentas.svelte";
  import Costos from "./pantallas/Costos.svelte";
  import Ajustes from "./pantallas/Ajustes.svelte";
  import {
    IcoAjustes, IcoAvisos, IcoCalendario, IcoCobros, IcoContratos, IcoCostos, IcoInicio, IcoMas, IcoNotas, IcoNube,
    IcoRentas, IcoSinNube, IcoSincronizando,
  } from "./lib/ui/iconos";

  const destinos = [
    { ruta: "", nombre: "Inicio", Ico: IcoInicio },
    { ruta: "contratos", nombre: "Contratos", Ico: IcoContratos },
    { ruta: "cobros", nombre: "Cobros", Ico: IcoCobros },
    { ruta: "calendario", nombre: "Calendario", Ico: IcoCalendario },
    { ruta: "notas", nombre: "Notas", Ico: IcoNotas },
    { ruta: "rentas", nombre: "Rentas", Ico: IcoRentas },
    { ruta: "costos", nombre: "Costos", Ico: IcoCostos },
    { ruta: "ajustes", nombre: "Ajustes", Ico: IcoAjustes },
  ];
  const enBarra = destinos.slice(0, 5);
  const enMas = destinos.slice(5);

  let panelAvisos = $state(false);
  let menuMas = $state(false);

  const seccion = $derived(nav.actual.partes[0] ?? "");
  const conteoAvisos = $derived.by(() => {
    void almacen.version;
    return avisosDeCitas(almacen.estado).length;
  });
  const nube = $derived(almacen.nube);

  onMount(() => {
    colorBarras("#f4f7fb");
    revisarAvisosDelSistema();
    const t = setInterval(revisarAvisosDelSistema, 60 * 60 * 1000);
    const guardarAlSalir = () => document.visibilityState === "hidden" && almacen.guardarYa();
    document.addEventListener("visibilitychange", guardarAlSalir);
    window.addEventListener("pagehide", () => almacen.guardarYa());
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", guardarAlSalir);
    };
  });

  function textoNube(): string {
    if (nube.estado === "local") return "Solo en este dispositivo";
    if (nube.estado === "en-linea") return "Sincronizado";
    if (nube.estado === "sincronizando") return "Sincronizando…";
    if (nube.estado === "conectando") return "Conectando…";
    return nube.estado === "error" ? "Error de nube" : "Sin conexión";
  }
</script>

<a class="saltar" href="#contenido" onclick={(e) => { e.preventDefault(); document.getElementById("contenido")?.focus(); }}>Saltar al contenido</a>

<div class="marco">
  <aside class="lateral" aria-label="Menú principal">
    <a class="marca" href="#/" aria-label="Montenegro Multimedia, ir al inicio">
      <img src={logo} alt="Montenegro Fotografía y Video" width="168" height="56" />
    </a>
    <nav>
      <ul>
        {#each destinos as d (d.ruta)}
          <li>
            <a href={"#/" + d.ruta} class="destino" aria-current={seccion === d.ruta ? "page" : undefined}>
              <d.Ico aria-hidden="true" />
              <span>{d.nombre}</span>
            </a>
          </li>
        {/each}
      </ul>
    </nav>
    <div class="lateral-pie">
      <button type="button" class="btn btn-texto lateral-boton" onclick={() => (panelAvisos = true)}>
        <IcoAvisos aria-hidden="true" />
        <span>Avisos</span>
        {#if conteoAvisos > 0}<span class="contador num" aria-label="{conteoAvisos} avisos">{conteoAvisos}</span>{/if}
      </button>
      <a class="estado-nube" href="#/ajustes?seccion=nube" data-estado={nube.estado}>
        {#if nube.estado === "en-linea"}<IcoNube aria-hidden="true" />{:else if nube.estado === "sincronizando" || nube.estado === "conectando"}<IcoSincronizando aria-hidden="true" />{:else}<IcoSinNube aria-hidden="true" />{/if}
        <span>{textoNube()}</span>
      </a>
    </div>
  </aside>

  <header class="superior">
    <a class="marca-chica" href="#/" aria-label="Montenegro Multimedia, ir al inicio">
      <img src={simbolo} alt="" width="32" height="33" />
      <span>Montenegro</span>
    </a>
    <div class="superior-acciones">
      <a class="btn btn-icono btn-texto" href="#/ajustes?seccion=nube" aria-label={"Nube: " + textoNube()} data-estado={nube.estado}>
        {#if nube.estado === "en-linea"}<IcoNube />{:else if nube.estado === "sincronizando" || nube.estado === "conectando"}<IcoSincronizando />{:else}<IcoSinNube />{/if}
      </a>
      <button type="button" class="btn btn-icono btn-texto campana" aria-label={conteoAvisos ? `Avisos: ${conteoAvisos}` : "Avisos"} onclick={() => (panelAvisos = true)}>
        <IcoAvisos />
        {#if conteoAvisos > 0}<span class="contador num" aria-hidden="true">{conteoAvisos}</span>{/if}
      </button>
    </div>
  </header>

  <main id="contenido" tabindex="-1">
    {#if almacen.errorGuardado}
      <p class="alerta-guardado" role="alert">{almacen.errorGuardado}</p>
    {/if}
    {#if seccion === ""}
      <Inicio />
    {:else if seccion === "contratos"}
      <Contratos />
    {:else if seccion === "cobros"}
      <Cobros />
    {:else if seccion === "calendario"}
      <Calendario />
    {:else if seccion === "notas"}
      <Notas />
    {:else if seccion === "rentas"}
      <Rentas />
    {:else if seccion === "costos"}
      <Costos />
    {:else if seccion === "ajustes"}
      <Ajustes />
    {:else}
      <div class="vacio"><strong>Esta página no existe.</strong><a class="liga" href="#/">Ir al inicio</a></div>
    {/if}
  </main>

  <nav class="inferior" aria-label="Menú principal">
    {#each enBarra as d (d.ruta)}
      <a href={"#/" + d.ruta} class="pestana" aria-current={seccion === d.ruta ? "page" : undefined}>
        <d.Ico aria-hidden="true" />
        <span>{d.nombre}</span>
      </a>
    {/each}
    <button type="button" class="pestana" aria-current={enMas.some((d) => d.ruta === seccion) ? "page" : undefined} aria-expanded={menuMas} onclick={() => (menuMas = !menuMas)}>
      <IcoMas aria-hidden="true" />
      <span>Más</span>
    </button>
  </nav>
</div>

{#if menuMas}
  <div class="fondo-mas" role="presentation" onclick={() => (menuMas = false)}></div>
  <div class="hoja-mas" role="menu" aria-label="Más secciones">
    {#each enMas as d (d.ruta)}
      <a role="menuitem" href={"#/" + d.ruta} class="opcion-mas" onclick={() => (menuMas = false)}>
        <d.Ico aria-hidden="true" />
        <span>{d.nombre}</span>
      </a>
    {/each}
  </div>
{/if}

<PanelAvisos abierto={panelAvisos} alCerrar={() => (panelAvisos = false)} alIr={(r) => { panelAvisos = false; ir(r); }} />

<div class="avisos" aria-live="polite">
  {#each avisos.lista as a (a.id)}
    <div class="aviso" class:aviso-error={a.tipo === "error"} role={a.tipo === "error" ? "alert" : "status"}>
      <span>{a.texto}</span>
      {#if a.accion}
        <button type="button" class="btn btn-chico btn-texto" onclick={() => { a.accion?.hacer(); avisos.quitar(a.id); }}>{a.accion.texto}</button>
      {/if}
    </div>
  {/each}
</div>


<style>
  .saltar { position: absolute; left: var(--space-md); top: -100px; z-index: var(--z-tooltip); padding: var(--space-xs) var(--space-md); background: var(--color-ink); color: var(--color-paper); border-radius: var(--radius-control); }
  .saltar:focus { top: var(--space-md); }

  .marco { min-height: 100dvh; padding-left: var(--sidebar-w); }
  main { padding: var(--space-xl) var(--space-xl) var(--space-2xl); max-width: 1180px; width: 100%; outline: none; }

  .lateral { position: fixed; top: 0; bottom: 0; left: 0; width: var(--sidebar-w); z-index: var(--z-sticky); display: flex; flex-direction: column; gap: var(--space-lg); padding: var(--space-lg) var(--space-md); background: var(--color-paper-2); border-right: 1px solid var(--color-rule); overflow-y: auto; }
  .marca { display: block; padding: 0 var(--space-xs); }
  .marca img { width: 168px; height: auto; }
  .lateral ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3xs); }
  .destino { display: flex; align-items: center; gap: var(--space-sm); min-height: var(--hit); padding: 0 var(--space-sm); border-radius: var(--radius-control); color: var(--color-ink-2); font-weight: 600; text-decoration: none; }
  .destino :global(svg) { width: 20px; height: 20px; flex-shrink: 0; }
  .destino[aria-current="page"] { background: var(--color-accent-weak); color: var(--color-ink); }
  .destino[aria-current="page"] :global(svg) { color: var(--color-accent-strong); }
  @media (hover: hover) { .destino:hover:not([aria-current="page"]) { background: var(--color-paper-3); color: var(--color-ink); } }
  .lateral-pie { margin-top: auto; display: grid; gap: var(--space-xs); }
  .lateral-boton { justify-content: flex-start; color: var(--color-ink-2); min-height: var(--hit); }
  .contador { margin-left: auto; min-width: 22px; height: 22px; padding: 0 var(--space-2xs); border-radius: var(--radius-pill); background: var(--color-ink); color: var(--color-paper); font-size: var(--text-xs); display: inline-grid; place-items: center; }
  .estado-nube { display: flex; align-items: center; gap: var(--space-xs); padding: var(--space-xs) var(--space-sm); border-radius: var(--radius-control); font-size: var(--text-sm); color: var(--color-ink-2); text-decoration: none; }
  .estado-nube :global(svg) { width: 18px; height: 18px; flex-shrink: 0; }
  .estado-nube[data-estado="error"] { color: var(--color-error); }
  .estado-nube[data-estado="sin-conexion"] { color: var(--color-warn); }
  @media (hover: hover) { .estado-nube:hover { background: var(--color-paper-3); } }

  .superior, .inferior { display: none; }
  .alerta-guardado { margin-bottom: var(--space-md); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-control); background: var(--color-error-weak); color: var(--color-error); font-size: var(--text-sm); }

  @media (max-width: 60rem) {
    .marco { padding-left: 0; }
    .lateral { display: none; }
    main { padding: var(--space-md) var(--space-md) calc(var(--tabbar-h) + var(--space-xl) + env(safe-area-inset-bottom)); }
    .superior { display: flex; position: sticky; top: 0; z-index: var(--z-sticky-nav); align-items: center; justify-content: space-between; gap: var(--space-sm); min-height: var(--topbar-h); padding: 0 var(--space-xs) 0 var(--space-md); background: var(--color-paper); border-bottom: 1px solid var(--color-rule); }
    .marca-chica { display: flex; align-items: center; gap: var(--space-xs); text-decoration: none; color: var(--color-ink); font-weight: 700; font-size: var(--text-lg); }
    .marca-chica img { width: 32px; height: auto; }
    .superior-acciones { display: flex; align-items: center; }
    .superior-acciones a[data-estado="error"] { color: var(--color-error); }
    .superior-acciones a[data-estado="sin-conexion"] { color: var(--color-warn); }
    .campana { position: relative; }
    .campana .contador { position: absolute; top: 2px; right: 0; min-width: 18px; height: 18px; font-size: 0.6875rem; }
    .inferior { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--z-sticky-nav); height: calc(var(--tabbar-h) + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); background: var(--color-paper); border-top: 1px solid var(--color-rule); }
    .pestana { display: grid; justify-items: center; align-content: center; gap: var(--space-3xs); min-width: 0; border: 0; background: transparent; color: var(--color-ink-2); font-size: var(--text-xs); font-weight: 600; text-decoration: none; cursor: pointer; }
    .pestana :global(svg) { width: 22px; height: 22px; }
    .pestana span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pestana[aria-current="page"] { color: var(--color-ink); }
    .pestana[aria-current="page"] :global(svg) { color: var(--color-accent-strong); }
    .fondo-mas { position: fixed; inset: 0; z-index: var(--z-dropdown); background: var(--print-overlay); }
    .hoja-mas { position: fixed; left: var(--space-sm); right: var(--space-sm); bottom: calc(var(--tabbar-h) + var(--space-xs) + env(safe-area-inset-bottom)); z-index: var(--z-modal); display: grid; padding: var(--space-xs); background: var(--color-paper); border-radius: var(--radius-card); box-shadow: var(--shadow-overlay); }
    .opcion-mas { display: flex; align-items: center; gap: var(--space-sm); min-height: 52px; padding: 0 var(--space-md); border-radius: var(--radius-control); color: var(--color-ink); font-weight: 600; text-decoration: none; }
    .opcion-mas :global(svg) { width: 20px; height: 20px; color: var(--color-ink-2); }
  }
  @media (min-width: 60.01rem) { .fondo-mas, .hoja-mas { display: none; } }
</style>
