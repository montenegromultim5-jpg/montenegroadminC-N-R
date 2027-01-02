<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { contrato, guardarContrato, nuevoContratoVacio } from "../../lib/datos/acciones";
  import { anticipoDe, disponibilidad, faltantesDeEquipo, fijarAnticipo, horasEnBloques, inversionDePaquete } from "../../lib/dominio/contratos";
  import { dinero, num, redondear } from "../../lib/dominio/dinero";
  import { duracionHoras, fechaLocalISO } from "../../lib/dominio/fechas";
  import { extraerPuntosDeTexto, extraerPuntosSoloConEtiqueta, textoDesdePuntos, type Punto } from "../../lib/dominio/puntos";
  import type { Evento } from "../../lib/dominio/tipos";
  import { ir, nav, regresar, soltarProteccion, type Protector } from "../../lib/ruta.svelte";
  import { borrarBorrador, guardarBorrador, leerBorrador } from "../../lib/datos/borrador";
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
  const inicioB: Evento = original ? JSON.parse(JSON.stringify(original)) : nuevoContratoVacio(inicial.fecha || fechaLocalISO());
  let b = $state<Evento>(inicioB);
  let puntos = $state<Punto[]>(extraerPuntosDeTexto(inicioB.detalles || ""));
  // El anticipo empieza en 0: solo se anota si de verdad te lo dieron. Al editar se puede cambiar o quitar
  // (es el primer pago, si se llama «anticipo»); los demás pagos no se tocan aquí.
  const previoAnticipo = original ? anticipoDe(original) : { tiene: false, monto: 0, otros: 0 };
  const otrosPagos = previoAnticipo.otros;
  let anticipo = $state(previoAnticipo.tiene ? String(previoAnticipo.monto) : "");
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

  const maxAnticipo = $derived(Math.max(0, redondear(num(b.total) - otrosPagos)));
  const mitad = $derived(Math.min(Math.round(num(b.total) / 2), maxAnticipo));
  const errorAnticipo = $derived(
    num(b.total) > 0 && num(anticipo) > maxAnticipo
      ? otrosPagos > 0
        ? `Con los otros pagos (${dinero(otrosPagos)}) el anticipo puede ser de hasta ${dinero(maxAnticipo)}.`
        : "El anticipo no puede ser mayor que el total."
      : "",
  );
  const quedaPorCobrar = $derived(Math.max(0, redondear(num(b.total) - num(anticipo) - otrosPagos)));

  /** El contrato como quedaría al guardarlo, con el anticipo que está escrito. */
  function conAnticipo(base: Evento): Evento {
    const ev: Evento = JSON.parse(JSON.stringify(base));
    fijarAnticipo(ev, anticipo, ev.fechaCotizacion || fechaLocalISO());
    return ev;
  }

  // ---------- Que no se pierda ni se guarde sin querer ----------
  const idBorrador = original?.id || "nuevo";
  const foto = () => JSON.stringify({ b: { ...$state.snapshot(b), detalles: "" }, puntos: $state.snapshot(puntos), anticipo: String(anticipo ?? "") });
  const base = foto();
  let guardado = false;
  let escribiBorrador = false;
  const protector: Protector = {
    sucio: () => !guardado && foto() !== base,
    hash: location.hash,
    titulo: esNuevo ? "¿Salir sin guardar el contrato?" : "¿Salir sin guardar los cambios?",
    texto: esNuevo
      ? "Este contrato todavía no está guardado. Si sales ahora no se guarda nada, ni el anticipo."
      : "Los cambios que le hiciste a este contrato todavía no están guardados.",
    guardar: () => void guardar(),
    alSalir: () => borrarBorrador(idBorrador),
  };
  onMount(() => {
    nav.protector = protector;
  });
  onDestroy(() => soltarProteccion(protector));

  // Si la app se cierra sin querer, lo escrito queda como borrador en este dispositivo
  const borradorGuardado = untrack(() => leerBorrador(idBorrador));
  let ofrecerBorrador = $state(
    borradorGuardado !== null &&
      JSON.stringify({ b: { ...borradorGuardado.b, detalles: "" }, puntos: borradorGuardado.puntos, anticipo: borradorGuardado.anticipo }) !== base,
  );
  $effect(() => {
    const f = foto();
    if (guardado) return;
    if (f === base) {
      if (escribiBorrador) borrarBorrador(idBorrador);
      return;
    }
    // Si empiezas a escribir otro contrato sin recuperar el borrador, el nuevo toma su lugar
    untrack(() => {
      if (ofrecerBorrador) ofrecerBorrador = false;
    });
    escribiBorrador = true;
    guardarBorrador({ id: idBorrador, b: $state.snapshot(b) as Evento, puntos: $state.snapshot(puntos) as Punto[], anticipo: String(anticipo ?? ""), cuando: Date.now() });
  });
  function recuperarBorrador() {
    if (!borradorGuardado) return;
    b = borradorGuardado.b;
    puntos = borradorGuardado.puntos;
    anticipo = borradorGuardado.anticipo;
    ofrecerBorrador = false;
  }
  function descartarBorrador() {
    borrarBorrador(idBorrador);
    ofrecerBorrador = false;
  }
  function cuandoBorrador(ms: number): string {
    const d = new Date(ms);
    return d.toLocaleDateString("es-MX", { day: "numeric", month: "long" }) + ", " + d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  }
  /** Ya quedó guardado: deja de preguntar y borra el borrador. */
  function listo(ev: Evento) {
    guardado = true;
    borrarBorrador(idBorrador);
    soltarProteccion(protector);
    return ev;
  }

  function elegirPaquete() {
    const p = almacen.estado.paquetes.find((x) => x.id === b.paqueteId);
    if (!p) return;
    b.paqueteNombre = p.nombre;
    b.horasTotales = p.horas;
    puntos = extraerPuntosSoloConEtiqueta(p.descripcion || "").puntos;
    b.inversionPaquete = inversionDePaquete(p, almacen.estado.config);
    b.inversionManualCero = false;
    if (num(p.precio) > 0) b.total = num(p.precio);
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
    if (errorAnticipo) {
      document.getElementById("ed-ant")?.focus();
      return null;
    }
    const ev = conAnticipo(b);
    ev.cliente = ev.cliente.trim();
    return listo(guardarContrato(ev, { impreso }));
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

  const previo = $derived.by((): Evento => conAnticipo(b));
</script>

<a class="volver btn btn-texto" href={original ? `#/contratos/${original.id}` : "#/contratos"}><IcoAtras aria-hidden="true" />{original ? original.cliente : "Contratos"}</a>
<h1>{esNuevo ? "Nuevo contrato" : `Editar contrato de ${original?.cliente}`}</h1>

{#if ofrecerBorrador && borradorGuardado}
  <div class="borrador" role="status">
    <p><strong>Tienes {esNuevo ? "un contrato sin guardar" : "cambios sin guardar"}{borradorGuardado.b.cliente?.trim() ? ` de ${borradorGuardado.b.cliente.trim()}` : ""}</strong> ({cuandoBorrador(borradorGuardado.cuando)}).</p>
    <div class="acciones">
      <button type="button" class="btn btn-primario btn-chico" onclick={recuperarBorrador}>Seguir con ese</button>
      <button type="button" class="btn btn-texto btn-chico" onclick={descartarBorrador}>Descartarlo</button>
    </div>
  </div>
{/if}

<!-- Sin botón de tipo «submit»: la tecla Enter o «Ir» del teclado ya no guarda el contrato sin querer -->
<form class="formulario" onsubmit={(e) => e.preventDefault()} novalidate>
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
      <div class="campo">
        <label for="ed-ant">Anticipo que te dejó ($)</label>
        <input id="ed-ant" class="entrada num" type="number" inputmode="decimal" min="0" step="any" placeholder="0" bind:value={anticipo} aria-invalid={Boolean(errorAnticipo)} aria-describedby="ed-ant-a" />
        <span id="ed-ant-a" class={errorAnticipo ? "error-campo" : "ayuda"}>
          {errorAnticipo || (num(anticipo) > 0 ? `Queda por cobrar ${dinero(quedaPorCobrar)}.` : "Déjalo en 0 si todavía no te pagó nada.")}
        </span>
        {#if num(anticipo) <= 0 && mitad > 0}
          <button type="button" class="btn btn-texto btn-chico poner-mitad" onclick={() => (anticipo = String(mitad))}>Dejó la mitad: {dinero(mitad)}</button>
        {/if}
      </div>
      {#if !esNuevo && otrosPagos > 0}
        <p class="pequeno tenue nota-pagos">Además tiene otros pagos por {dinero(otrosPagos)}. Esos se ven y se cambian en la ficha del contrato.</p>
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
    <button type="button" class="btn btn-primario" onclick={guardar} disabled={revisando} aria-busy={revisando}>{revisando ? "Revisando fecha…" : "Guardar"}</button>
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
  .poner-mitad { justify-self: start; margin-top: calc(-1 * var(--space-2xs)); }
  .borrador { display: grid; gap: var(--space-xs); padding: var(--space-sm) var(--space-md); margin-bottom: var(--space-md); border-radius: var(--radius-card); background: var(--color-warn-weak); border: 1px solid color-mix(in oklab, var(--color-warn) 35%, transparent); }
  .borrador p { margin: 0; }
  .borrador .acciones { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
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
