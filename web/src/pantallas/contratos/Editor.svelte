<script lang="ts">
  import { untrack } from "svelte";
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { contrato, guardarContrato, nuevoContratoVacio } from "../../lib/datos/acciones";
  import { disponibilidad, faltantesDeEquipo, horasEnBloques, inversionDePaquete, saldoBase } from "../../lib/dominio/contratos";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { duracionHoras, fechaLocalISO } from "../../lib/dominio/fechas";
  import { extraerPuntosDeTexto, extraerPuntosSoloConEtiqueta, textoDesdePuntos, type Punto } from "../../lib/dominio/puntos";
  import type { Evento } from "../../lib/dominio/tipos";
  import { nuevoId } from "../../lib/dominio/texto";
  import { ir, regresar } from "../../lib/ruta.svelte";
  import Dialogo from "../../lib/ui/Dialogo.svelte";
  import ContratoDoc from "../../impresion/ContratoDoc.svelte";
  import { imprimir } from "../../impresion/imprimir.svelte";
  import { IcoAgregar, IcoAtras, IcoBorrar, IcoDinero, IcoEquipo, IcoLugar, IcoPaquetes, IcoPersonas, IcoReloj, IcoSesion, IcoVer } from "../../lib/ui/iconos";
  import EditorPuntos from "../../lib/ui/EditorPuntos.svelte";
  import FechaOcupada from "../FechaOcupada.svelte";
  import { colaboracion, type EstadoFecha } from "../../lib/datos/colaboracion.svelte";
  import { avisos } from "../../lib/ui/avisos.svelte";

  let { id, fecha = "" }: { id: string; fecha?: string } = $props();

  // La pantalla se vuelve a crear al cambiar de contrato ({#key} en Contratos.svelte): basta el valor inicial
  const inicial = untrack(() => ({ id, fecha }));
  const original = inicial.id ? contrato(inicial.id) : undefined;
  let b = $state<Evento>(original ? JSON.parse(JSON.stringify(original)) : nuevoContratoVacio(inicial.fecha || fechaLocalISO()));
  let puntos = $state<Punto[]>(extraerPuntosDeTexto(b.detalles || ""));
  let anticipo = $state(original ? "" : String(Math.round(num(b.total) * 0.5) || ""));
  let intento = $state(false);
  let errorEquipo = $state("");
  let vistaPrevia = $state(false);
  const esNuevo = !original;

  $effect(() => {
    b.detalles = textoDesdePuntos(puntos);
  });

  const disp = $derived.by(() => {
    void almacen.version;
    return disponibilidad(almacen.estado, b.fecha, original?.id || "");
  });
  const horasBloques = $derived(horasEnBloques(b.bloques));
  const faltan = $derived({ cliente: !b.cliente.trim(), fecha: !b.fecha });

  function elegirPaquete() {
    const p = almacen.estado.paquetes.find((x) => x.id === b.paqueteId);
    if (!p) return;
    b.paqueteNombre = p.nombre;
    b.horasTotales = p.horas;
    puntos = extraerPuntosSoloConEtiqueta(p.descripcion || "").puntos;
    b.inversionPaquete = inversionDePaquete(p, almacen.estado.config);
    b.inversionManualCero = false;
    if (num(p.precio) > 0) {
      b.total = num(p.precio);
      if (esNuevo) anticipo = String(Math.round(num(p.precio) * 0.5));
    }
  }

  function agregarBloque() {
    b.bloques = [...(b.bloques || []), { nombre: `Bloque ${(b.bloques?.length || 0) + 1}`, inicio: "18:00", fin: "20:00" }];
  }

  function construir(impreso: boolean): Evento | null {
    intento = true;
    if (faltan.cliente || faltan.fecha) {
      document.getElementById(faltan.cliente ? "ed-cliente" : "ed-fecha")?.focus();
      return null;
    }
    const falta = faltantesDeEquipo(b.equipo, disp);
    if (falta.length) {
      errorEquipo = "No alcanza el equipo ese día: " + falta.join("; ") + ".";
      document.getElementById("ed-equipo")?.scrollIntoView({ block: "center" });
      return null;
    }
    errorEquipo = "";
    const ev: Evento = JSON.parse(JSON.stringify(b));
    ev.cliente = ev.cliente.trim();
    if (esNuevo) {
      const a = num(anticipo);
      ev.abonos = a > 0 ? [{ id: nuevoId("ab"), fecha: ev.fechaCotizacion || fechaLocalISO(), monto: a, nota: "1er Anticipo (Al firmar contrato)" }] : [];
    }
    return guardarContrato(ev, { impreso });
  }

  // Calendario compartido: un colaborador no registra eventos el día que el administrador ya tiene uno
  let bloqueo = $state<EstadoFecha | null>(null);
  let revisando = $state(false);

  async function fechaPermitida(): Promise<boolean> {
    intento = true;
    if (faltan.cliente || faltan.fecha) {
      document.getElementById(faltan.cliente ? "ed-cliente" : "ed-fecha")?.focus();
      return false;
    }
    if (almacen.cuenta?.rol !== "colaborador") return true;
    if (original && original.fecha === b.fecha) return true;
    revisando = true;
    const estado = await colaboracion.revisarFecha(b.fecha);
    revisando = false;
    if (estado === "libre" || estado === "aprobada") return true;
    bloqueo = estado;
    return false;
  }

  /** Al administrador solo se le avisa si un colaborador también tiene evento ese día. */
  function avisarOtros(ev: Evento) {
    if (almacen.cuenta?.rol !== "admin") return;
    const otros = colaboracion.otrosEn(ev.fecha).filter((o) => o.e > 0);
    if (otros.length) avisos.mostrar(`Ojo: ${otros.map((o) => o.nombre).join(" y ")} también ${otros.length === 1 ? "tiene" : "tienen"} evento ese día.`);
  }

  async function guardar() {
    if (!(await fechaPermitida())) return;
    const ev = construir(false);
    if (!ev) return;
    avisarOtros(ev);
    ir(`/contratos/${ev.id}`, undefined, true);
  }

  async function guardarEImprimir() {
    if (!(await fechaPermitida())) return;
    const ev = construir(true);
    if (!ev) return;
    avisarOtros(ev);
    ir(`/contratos/${ev.id}`, undefined, true);
    await imprimir({ tipo: "contrato", evento: ev, vista: "ambos" }, `Contrato ${ev.cliente}`);
  }

  /** Después de pedir autorización: se guarda sin imprimir y queda "en espera". */
  function guardarEnEspera() {
    const ev = construir(false);
    if (ev) ir(`/contratos/${ev.id}`, undefined, true);
  }

  const previo = $derived.by((): Evento => {
    const ev: Evento = JSON.parse(JSON.stringify(b));
    if (esNuevo && num(anticipo) > 0) ev.abonos = [{ fecha: ev.fechaCotizacion || "", monto: num(anticipo), nota: "1er Anticipo (Al firmar contrato)" }];
    return ev;
  });
</script>

<a class="volver btn btn-texto" href={original ? `#/contratos/${original.id}` : "#/contratos"}><IcoAtras aria-hidden="true" />{original ? original.cliente : "Contratos"}</a>
<h1>{esNuevo ? "Nuevo contrato" : `Editar contrato de ${original?.cliente}`}</h1>

<form class="formulario" onsubmit={(e) => { e.preventDefault(); guardar(); }} novalidate>
  <fieldset>
    <legend><span class="insignia chica tono-turquesa" aria-hidden="true"><IcoPersonas /></span>Cliente</legend>
    <div class="rejilla">
      <div class="campo">
        <label for="ed-cliente">Nombre</label>
        <input id="ed-cliente" class="entrada" autocomplete="name" bind:value={b.cliente} aria-invalid={intento && faltan.cliente} aria-describedby="ed-cliente-e" />
        <span id="ed-cliente-e" class="error-campo">{intento && faltan.cliente ? "Escribe el nombre del cliente." : ""}</span>
      </div>
      <div class="campo">
        <label for="ed-tel">Teléfono</label>
        <input id="ed-tel" class="entrada" type="tel" inputmode="tel" autocomplete="tel" bind:value={b.telefono} />
        <span class="ayuda">Para mandarle recibos por WhatsApp.</span>
      </div>
      <div class="campo">
        <label for="ed-tel2">Otro teléfono</label>
        <input id="ed-tel2" class="entrada" type="tel" inputmode="tel" bind:value={b.telefono2} />
        <span class="ayuda"></span>
      </div>
    </div>
  </fieldset>

  <fieldset>
    <legend><span class="insignia chica tono-turquesa" aria-hidden="true"><IcoLugar /></span>Evento</legend>
    <div class="rejilla">
      <div class="campo">
        <label for="ed-fecha">Fecha del evento</label>
        <input id="ed-fecha" class="entrada" type="date" bind:value={b.fecha} aria-invalid={intento && faltan.fecha} />
        <span class="error-campo">{intento && faltan.fecha ? "Elige la fecha del evento." : ""}</span>
      </div>
      <div class="campo">
        <label for="ed-cot">Fecha de cotización</label>
        <input id="ed-cot" class="entrada" type="date" bind:value={b.fechaCotizacion} />
        <span class="ayuda"></span>
      </div>
      <div class="campo">
        <label for="ed-lugar">Municipio</label>
        <input id="ed-lugar" class="entrada" bind:value={b.lugar} placeholder="Tenancingo" />
        <span class="ayuda"></span>
      </div>
    </div>
    <div class="rejilla">
      <div class="campo">
        <label for="ed-cer">Dirección de la ceremonia</label>
        <input id="ed-cer" class="entrada" bind:value={b.dirCeremonia} />
      </div>
      <div class="campo">
        <label for="ed-rec">Salón o lugar de la recepción</label>
        <input id="ed-rec" class="entrada" bind:value={b.dirRecepcion} />
      </div>
      <div class="campo">
        <label for="ed-maps">Ubicación en Google Maps</label>
        <input id="ed-maps" class="entrada" type="url" inputmode="url" bind:value={b.mapsUrl} placeholder="Enlace (opcional)" />
      </div>
    </div>
  </fieldset>

  <fieldset>
    <legend><span class="insignia chica tono-ambar" aria-hidden="true"><IcoReloj /></span>Horario</legend>
    <div class="segmentado" role="group" aria-label="Cómo va el horario en el contrato">
      <button type="button" aria-pressed={(b.modoHorario || "bloques") === "bloques"} onclick={() => (b.modoHorario = "bloques")}>Por bloques</button>
      <button type="button" aria-pressed={b.modoHorario === "vacio"} onclick={() => (b.modoHorario = "vacio")}>Espacio en blanco</button>
      <button type="button" aria-pressed={b.modoHorario === "pendiente"} onclick={() => (b.modoHorario = "pendiente")}>Por confirmar</button>
    </div>
    {#if (b.modoHorario || "bloques") === "bloques"}
      <div class="bloques">
        {#each b.bloques || [] as bl, i (i)}
          <div class="bloque">
            <div class="campo"><label for="bl-n-{i}">Bloque</label><input id="bl-n-{i}" class="entrada" bind:value={bl.nombre} /></div>
            <div class="campo"><label for="bl-i-{i}">De</label><input id="bl-i-{i}" class="entrada" type="time" bind:value={bl.inicio} /></div>
            <div class="campo"><label for="bl-f-{i}">A</label><input id="bl-f-{i}" class="entrada" type="time" bind:value={bl.fin} /></div>
            <span class="duracion num">{duracionHoras(bl.inicio, bl.fin)} h</span>
            <button type="button" class="btn btn-icono btn-texto" aria-label="Quitar este bloque" onclick={() => (b.bloques = (b.bloques || []).filter((_, k) => k !== i))}><IcoBorrar /></button>
          </div>
        {/each}
        <button type="button" class="btn btn-secundario btn-chico agregar" onclick={agregarBloque}><IcoAgregar aria-hidden="true" />Agregar bloque</button>
      </div>
    {:else}
      <p class="tenue pequeno">{b.modoHorario === "vacio" ? "El contrato deja las horas en blanco para escribirlas a mano." : "El contrato dice que el horario está por confirmar."}</p>
    {/if}
    <div class="campo horas">
      <label for="ed-horas">Horas contratadas</label>
      <input id="ed-horas" class="entrada num" type="number" inputmode="numeric" min="0" step="0.5" bind:value={b.horasTotales} />
      <span class="ayuda" class:aviso={(b.modoHorario || "bloques") === "bloques" && horasBloques !== num(b.horasTotales)}>
        {(b.modoHorario || "bloques") === "bloques" ? `${horasBloques} h en bloques` : ""}
      </span>
    </div>
  </fieldset>

  <fieldset>
    <legend><span class="insignia chica tono-violeta" aria-hidden="true"><IcoPaquetes /></span>Paquete y lo que incluye</legend>
    <div class="campo">
      <label for="ed-paq">Paquete</label>
      <select id="ed-paq" class="entrada" bind:value={b.paqueteId} onchange={elegirPaquete}>
        <option value="">Sin paquete del catálogo</option>
        {#each almacen.estado.paquetes as p (p.id)}<option value={p.id}>{p.nombre}{num(p.precio) > 0 ? `, ${dinero(p.precio)}` : ""}</option>{/each}
      </select>
      <span class="ayuda">Al elegirlo se llenan las horas, lo que incluye, el precio y la inversión.</span>
    </div>
    {#if !b.paqueteId}
      <div class="campo">
        <label for="ed-paqn">Nombre del servicio</label>
        <input id="ed-paqn" class="entrada" bind:value={b.paqueteNombre} placeholder="Servicio de fotografía y video" />
      </div>
    {/if}
    <EditorPuntos bind:puntos prefijo="pt" horas={b.horasTotales || 6} alCargarTxt={(t) => (puntos = extraerPuntosDeTexto(t))} />
  </fieldset>

  <fieldset id="ed-equipo">
    <legend><span class="insignia chica tono-azul" aria-hidden="true"><IcoEquipo /></span>Equipo que se aparta ese día</legend>
    <div class="equipo">
      {#each almacen.estado.inventario as eq (eq.id)}
        {@const d = disp[eq.id]}
        <div class="campo">
          <label for="eq-{eq.id}">{eq.nombre}</label>
          <input id="eq-{eq.id}" class="entrada num" type="number" inputmode="numeric" min="0" max={d?.disponible ?? eq.total} value={b.equipo?.[eq.id] ?? 0}
            oninput={(e) => { const v = num((e.currentTarget as HTMLInputElement).value); b.equipo = { ...(b.equipo || {}), [eq.id]: v }; if (v <= 0) delete b.equipo[eq.id]; }} />
          <span class="ayuda">Libres ese día: {d?.disponible ?? eq.total} de {eq.total}</span>
        </div>
      {/each}
    </div>
    {#if errorEquipo}<p class="error-campo" role="alert">{errorEquipo}</p>{/if}
  </fieldset>

  <fieldset>
    <legend><span class="insignia chica tono-verde" aria-hidden="true"><IcoDinero /></span>Precio</legend>
    <div class="rejilla">
      <div class="campo">
        <label for="ed-total">Total del contrato ($)</label>
        <input id="ed-total" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={b.total} />
        <span class="ayuda"></span>
      </div>
      <div class="campo">
        <label for="ed-inv">Inversión ($)</label>
        <input id="ed-inv" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={b.inversionPaquete} />
        <span class="ayuda">Lo que te cuesta producirlo. Libres: {dinero(Math.max(0, num(b.total) - num(b.inversionPaquete)))}</span>
      </div>
      {#if esNuevo}
        <div class="campo">
          <label for="ed-ant">Anticipo al firmar ($)</label>
          <input id="ed-ant" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={anticipo} />
          <span class="ayuda">Queda por cobrar {dinero(Math.max(0, num(b.total) - num(anticipo)))}.</span>
        </div>
      {:else}
        <p class="pequeno tenue nota-pagos">Pagado {dinero(num(b.total) - saldoBase(b))}, falta {dinero(saldoBase(b))}. Los pagos se registran en la ficha del contrato.</p>
      {/if}
    </div>
  </fieldset>

  <fieldset>
    <legend><span class="insignia chica tono-violeta" aria-hidden="true"><IcoSesion /></span>Sesión de fotos (opcional)</legend>
    <div class="rejilla">
      <div class="campo"><label for="ed-sf">Fecha</label><input id="ed-sf" class="entrada" type="date" bind:value={b.fechaSesion} /></div>
      <div class="campo"><label for="ed-sh">Hora</label><input id="ed-sh" class="entrada" type="time" bind:value={b.horaSesion} /></div>
      <div class="campo"><label for="ed-sl">Lugar</label><input id="ed-sl" class="entrada" bind:value={b.lugarSesion} /></div>
    </div>
  </fieldset>

  <div class="barra">
    <button type="button" class="btn btn-texto" onclick={() => regresar("/contratos")}>Cancelar</button>
    <button type="button" class="btn btn-secundario" onclick={() => (vistaPrevia = true)}><IcoVer aria-hidden="true" />Vista previa</button>
    <button type="button" class="btn btn-secundario" onclick={guardarEImprimir} disabled={revisando}>Guardar e imprimir</button>
    <button type="submit" class="btn btn-primario" disabled={revisando} aria-busy={revisando}>{revisando ? "Revisando fecha…" : "Guardar"}</button>
  </div>
</form>

<FechaOcupada
  abierto={bloqueo !== null}
  fecha={b.fecha}
  estado={bloqueo ?? "ocupado"}
  motivo={[b.cliente.trim(), b.paqueteNombre].filter(Boolean).join(" · ")}
  alContinuar={guardarEnEspera}
  alCerrar={() => { bloqueo = null; }}
/>

<Dialogo abierto={vistaPrevia} titulo="Vista previa del contrato" ancho alCerrar={() => (vistaPrevia = false)}>
  <div class="previa">
    <div class="hoja-escalada">
      <ContratoDoc evento={previo} config={almacen.estado.config} paquetes={almacen.estado.paquetes} inventario={almacen.estado.inventario} />
    </div>
  </div>
</Dialogo>

<style>
  .volver { margin-left: calc(-1 * var(--space-sm)); margin-bottom: var(--space-xs); }
  h1 { margin-bottom: var(--space-lg); }
  .formulario { display: grid; gap: var(--space-lg); }
  .formulario { gap: var(--space-md); }
  fieldset { margin: 0; padding: var(--space-lg); border: 1px solid var(--color-line); border-radius: var(--radius-card); background: var(--color-card); box-shadow: var(--shadow-card); display: grid; gap: var(--space-md); min-width: 0; }
  legend { float: left; width: 100%; display: flex; align-items: center; gap: var(--space-xs); font-size: var(--text-lg); font-weight: 700; padding: 0; }
  .bloques { display: grid; gap: var(--space-sm); }
  .bloque { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) 3rem auto; gap: var(--space-sm); align-items: end; }
  .duracion { padding-bottom: var(--space-sm); color: var(--color-ink-2); font-size: var(--text-sm); }
  .agregar { justify-self: start; }
  .horas { max-width: 14rem; }
  .ayuda.aviso { color: var(--color-warn); }
  .equipo { display: grid; gap: var(--space-md); grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); }
  .nota-pagos { align-self: center; }
  .barra { position: sticky; bottom: 0; z-index: var(--z-raised); display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-xs); padding: var(--space-sm) 0; background: var(--color-paper); border-top: 1px solid var(--color-line); }
  .previa { overflow: auto; background: var(--color-paper-3); padding: var(--space-md); border-radius: var(--radius-control); }
  .hoja-escalada { width: 199.9mm; padding: 8mm; background: var(--print-paper); zoom: 0.62; margin: 0 auto; }

  @media (max-width: 60rem) {
    .barra { bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom)); }
  }
  @media (max-width: 40rem) {
    fieldset { padding: var(--space-md); margin-inline: calc(-1 * var(--space-2xs)); }
    .bloque { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; }
    .bloque .campo:first-child { grid-column: 1 / -1; }
    .bloque .duracion { display: none; }
    .barra .btn { flex: 1 1 auto; }
    .barra .btn-texto { flex: 0 0 auto; }
    .hoja-escalada { zoom: 0.42; }
  }
</style>
