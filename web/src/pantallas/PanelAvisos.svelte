<script lang="ts">
  // Lo que viene pronto: eventos y sesiones en 7 días o menos, rentas en 3 días o menos.
  import { almacen } from "../lib/datos/almacen.svelte";
  import { avisos, type Cita } from "../lib/dominio/agenda";
  import { dinero } from "../lib/dominio/dinero";
  import { diasHasta, fechaLarga } from "../lib/dominio/fechas";
  import { ES_APP, pedirPermisoAvisos, permisoAvisos } from "../lib/app/puente";
  import { revisarAvisosDelSistema } from "../lib/app/recordatorios";
  import Dialogo from "../lib/ui/Dialogo.svelte";
  import { TONO, claseTono } from "../lib/ui/tonos";
  import { IcoSiguiente } from "../lib/ui/iconos";
  import { colaboracion, type Solicitud } from "../lib/datos/colaboracion.svelte";
  import { avisos as flotantes } from "../lib/ui/avisos.svelte";

  interface Props {
    abierto: boolean;
    alCerrar: () => void;
    alIr: (ruta: string) => void;
  }
  let { abierto, alCerrar, alIr }: Props = $props();

  let permiso = $state<"granted" | "denied" | "default">("default");
  let pidiendo = $state(false);

  $effect(() => {
    if (!abierto) return;
    permisoAvisos().then((p) => (permiso = p));
  });

  const grupos = $derived.by(() => {
    void almacen.version;
    const m = new Map<string, Cita[]>();
    for (const c of avisos(almacen.estado)) {
      if (!m.has(c.fecha)) m.set(c.fecha, []);
      m.get(c.fecha)!.push(c);
    }
    return [...m.entries()];
  });

  const nombreTipo = { evento: "Evento", sesion: "Sesión", renta: "Renta" } as const;

  function tituloDia(f: string): string {
    const d = diasHasta(f);
    if (d === 0) return "Hoy";
    if (d === 1) return "Mañana";
    const t = fechaLarga(f);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function ruta(c: Cita): string {
    if (c.tipo === "evento") return `/contratos/${c.id}`;
    if (c.tipo === "renta") return `/rentas/${c.id}`;
    return `/calendario?dia=${c.fecha}`;
  }

  // Autorizaciones del calendario compartido
  const esAdmin = $derived(almacen.cuenta?.rol === "admin");
  const pendientes = $derived(esAdmin ? colaboracion.pendientes() : []);
  const respuestas = $derived(almacen.cuenta?.rol === "colaborador" ? colaboracion.respuestas().slice(0, 6) : []);
  let respondiendo = $state("");
  let notas = $state<Record<string, string>>({});

  /** Lo que el administrador tiene ese día (para decidir) */
  function miDia(fecha: string): string {
    const n = almacen.estado.eventos.filter((e) => e.fecha === fecha);
    return n.length ? `Tú tienes ${n.length === 1 ? "un evento" : `${n.length} eventos`}: ${n.map((e) => e.cliente).join(", ")}.` : "Ya no tienes eventos ese día.";
  }

  async function responder(s: Solicitud, estado: "aprobada" | "rechazada") {
    respondiendo = s.id;
    try {
      await colaboracion.responder(s, estado, notas[s.id] || "");
      flotantes.mostrar(estado === "aprobada" ? `Autorizaste el ${fechaLarga(s.fecha)} a ${s.nombre}.` : `Le dijiste que no a ${s.nombre} para el ${fechaLarga(s.fecha)}.`);
    } catch (e) {
      flotantes.error((e as Error).message);
    } finally {
      respondiendo = "";
    }
  }

  async function activar() {
    pidiendo = true;
    permiso = await pedirPermisoAvisos();
    pidiendo = false;
    if (permiso === "granted") revisarAvisosDelSistema();
  }
</script>

<Dialogo {abierto} titulo="Avisos" {alCerrar}>
  {#if pendientes.length}
    <section class="dia" aria-labelledby="av-solicitudes">
      <h3 id="av-solicitudes">Te piden autorización</h3>
      <ul>
        {#each pendientes as s (s.uid + s.id)}
          <li class="tarjeta franja tono-rosa solicitud">
            <p><strong>{s.nombre}</strong> quiere registrar un evento el <strong>{fechaLarga(s.fecha)}</strong>.</p>
            {#if s.motivo}<p class="pequeno">«{s.motivo}»</p>{/if}
            <p class="tenue pequeno">{miDia(s.fecha)}</p>
            <input class="entrada entrada-chica" placeholder="Mensaje para {s.nombre} (opcional)" aria-label="Mensaje para {s.nombre}" bind:value={notas[s.id]} maxlength="200" />
            <div class="acciones">
              <button type="button" class="btn btn-primario btn-chico tono-verde" disabled={respondiendo === s.id} onclick={() => responder(s, "aprobada")}>Autorizar</button>
              <button type="button" class="btn btn-secundario btn-chico" disabled={respondiendo === s.id} onclick={() => responder(s, "rechazada")}>No autorizar</button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  {#if respuestas.length}
    <section class="dia" aria-labelledby="av-respuestas">
      <h3 id="av-respuestas">Respuestas de {colaboracion.nombreAdmin()}</h3>
      <ul>
        {#each respuestas as s (s.id)}
          <li class="tarjeta franja solicitud {s.estado === 'aprobada' ? 'tono-verde' : 'tono-rosa'}">
            <p><strong>{s.estado === "aprobada" ? "Autorizado" : "No autorizado"}:</strong> {fechaLarga(s.fecha)}{s.motivo ? `, ${s.motivo}` : ""}</p>
            {#if s.respuesta}<p class="pequeno">«{s.respuesta}»</p>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <p class="tenue pequeno">Eventos y sesiones de los próximos 7 días, y rentas de los próximos 3.</p>
  {#if grupos.length === 0}
    <div class="vacio"><strong>Nada pendiente en estos días.</strong><span>Cuando se acerque un evento, una sesión o una renta, aparece aquí.</span></div>
  {:else}
    {#each grupos as [fecha, citas] (fecha)}
      <section class="dia" aria-labelledby="av-{fecha}">
        <h3 id="av-{fecha}">{tituloDia(fecha)}</h3>
        <ul>
          {#each citas as c (c.tipo + c.id)}
            <li class="tarjeta franja {claseTono(TONO[c.tipo])}">
              <button type="button" class="cita" onclick={() => alIr(ruta(c))}>
                <span class="hora num">{c.hora || "Todo el día"}</span>
                <span class="que">
                  <strong>{c.titulo}</strong>
                  <span class="tenue pequeno">{c.detalle}{c.lugar ? `, ${c.lugar}` : ""}</span>
                  <span class="marcas">
                    <span class="chip">{nombreTipo[c.tipo]}</span>
                    {#if c.saldo > 0}<span class="chip tono-rosa num">Saldo {dinero(c.saldo)}</span>{/if}
                  </span>
                </span>
                <IcoSiguiente aria-hidden="true" />
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}

  <div class="sistema pozo">
    {#if permiso === "granted"}
      <p class="pequeno">Los avisos de {ES_APP ? "este teléfono" : "este navegador"} están activos: te avisamos el día anterior y el mismo día.</p>
    {:else if permiso === "denied"}
      <p class="pequeno">Los avisos están bloqueados. Actívalos en los permisos de {ES_APP ? "la app en Ajustes del teléfono" : "este sitio en el navegador"}.</p>
    {:else}
      <p class="pequeno">Recibe un aviso el día anterior y el mismo día de cada evento, sesión o renta.</p>
      <button type="button" class="btn btn-secundario btn-chico" disabled={pidiendo} onclick={activar}>Activar avisos</button>
    {/if}
  </div>
</Dialogo>

<style>
  .dia { display: grid; gap: var(--space-xs); }
  .dia h3 { color: var(--color-ink-2); font-size: var(--text-sm); }
  .dia ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .cita { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr) auto; gap: var(--space-sm); align-items: center; width: 100%; padding: var(--space-sm) var(--space-sm) var(--space-sm) var(--space-md); border: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; font: inherit; }
  .cita :global(svg) { width: 18px; height: 18px; color: var(--color-ink-2); }
  .cita:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; border-radius: var(--radius-small); }
  @media (hover: hover) { .cita:hover strong { text-decoration: underline; } }
  .hora { font-size: var(--text-sm); font-weight: 700; color: var(--tono-fuerte); }
  .marcas { display: flex; flex-wrap: wrap; gap: var(--space-2xs); }
  .que { display: grid; gap: var(--space-3xs); justify-items: start; min-width: 0; }
  .sistema { display: grid; gap: var(--space-xs); justify-items: start; }
  .solicitud { display: grid; gap: var(--space-xs); padding: var(--space-sm) var(--space-sm) var(--space-sm) var(--space-md); }
  .solicitud p { margin: 0; }
</style>
