<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import {
    alternarPrioridad, borrarPago, cambiarEtapa, cambiarRecargos, contrato, editarContrato, eliminarContrato, liquidarContrato, marcarImpreso, registrarPago,
  } from "../../lib/datos/acciones";
  import { ETAPAS, equipoTexto, estadoDeuda, inversionEfectiva, pagosDe, textosHorario } from "../../lib/dominio/contratos";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { calendarDeEvento, urlMaps, whatsappCobroContrato, whatsappReciboAbono } from "../../lib/dominio/enlaces";
  import { fechaCorta, fechaLarga, fechaLocalISO, relativo } from "../../lib/dominio/fechas";
  import { extraerPuntosDeTexto } from "../../lib/dominio/puntos";
  import type { Sesion } from "../../lib/dominio/tipos";
  import { abrirExterno } from "../../lib/app/puente";
  import { ir } from "../../lib/ruta.svelte";
  import SesionDialogo from "../SesionDialogo.svelte";
  import {
    IcoAgendar, IcoAtras, IcoBorrar, IcoEditar, IcoLugar, IcoMensaje, IcoPrioridad, IcoTelefono, IcoVer,
  } from "../../lib/ui/iconos";

  let { id }: { id: string } = $props();

  const ev = $derived.by(() => {
    void almacen.version;
    return contrato(id);
  });
  const deuda = $derived.by(() => {
    void almacen.version;
    return ev ? estadoDeuda(ev) : null;
  });
  const pagos = $derived.by(() => {
    void almacen.version;
    return ev ? pagosDe(ev) : [];
  });

  let pago = $state({ monto: "", fecha: fechaLocalISO(), nota: "" });
  let errorPago = $state("");
  let fotos = $state("");
  let editandoDinero = $state(false);
  let dinero_ = $state({ total: "", inversion: "" });
  let dialogoSesion = $state(false);

  $effect(() => {
    if (ev) fotos = ev.fotosSeleccionadas || "";
  });

  function guardarPago(e: SubmitEvent) {
    e.preventDefault();
    if (!ev) return;
    if (num(pago.monto) <= 0) {
      errorPago = "Escribe cuánto pagó.";
      document.getElementById("pago-monto")?.focus();
      return;
    }
    registrarPago(ev.id, { monto: num(pago.monto), fecha: pago.fecha, nota: pago.nota });
    pago = { monto: "", fecha: fechaLocalISO(), nota: "" };
    errorPago = "";
  }

  function abrirDinero() {
    if (!ev) return;
    dinero_ = { total: String(ev.total ?? 0), inversion: String(inversionEfectiva(ev, almacen.estado.paquetes, almacen.estado.config)) };
    editandoDinero = true;
  }
  function guardarDinero() {
    if (!ev) return;
    const inv = num(dinero_.inversion);
    editarContrato(ev.id, { total: num(dinero_.total), inversionPaquete: inv, inversionManualCero: inv === 0 });
    editandoDinero = false;
  }

  const sesionDelContrato = $derived.by((): Sesion | null => {
    void almacen.version;
    if (!ev) return null;
    const propia = almacen.estado.sesiones.find((s) => s.contratoId === ev.id);
    if (propia) return propia;
    if (ev.fechaSesion) return { id: "evses_" + ev.id, contratoId: ev.id, tipo: "Sesión de fotos", fecha: ev.fechaSesion, horaInicio: ev.horaSesion || "16:00", horaFin: "18:00", cliente: ev.cliente, telefono: ev.telefono, lugar: ev.lugarSesion || "" };
    return null;
  });

  const horario = $derived(ev ? textosHorario(ev.modoHorario || "bloques", ev.bloques, ev.horasTotales) : null);
  const puntos = $derived(ev ? extraerPuntosDeTexto(ev.detalles || "") : []);
  const mapa = $derived(ev ? urlMaps(ev.mapsUrl, ev.dirRecepcion, ev.lugar) : "");

  function borrar() {
    if (!ev) return;
    eliminarContrato(ev.id);
    ir("/contratos");
  }
</script>

{#if !ev}
  <div class="vacio">
    <strong>Este contrato ya no existe.</strong>
    <span>Pudo haberse borrado en otro dispositivo.</span>
    <a class="btn btn-secundario" href="#/contratos">Ver contratos</a>
  </div>
{:else}
  <a class="volver btn btn-texto" href="#/contratos"><IcoAtras aria-hidden="true" />Contratos</a>

  <header class="cabeza">
    <div class="titulo">
      <h1>{ev.cliente}</h1>
      <p class="meta">
        <span>{fechaLarga(ev.fecha)} ({relativo(ev.fecha).toLowerCase()})</span>
        {#if ev.lugar || ev.dirRecepcion}<span>{[ev.dirRecepcion, ev.lugar].filter((s) => s && s !== "Por confirmar").join(", ")}</span>{/if}
      </p>
      <p class="marcas">
        {#if ev.esEventoSinContrato}<span class="estado">Contrato en papel</span>{/if}
        {#if ev.impreso === false && !ev.esEventoSinContrato}<span class="estado estado-aviso">Sin imprimir</span>{/if}
        {#if ev.prioridad === "alta"}<span class="estado estado-error"><IcoPrioridad aria-hidden="true" />Prioridad alta</span>{/if}
      </p>
    </div>
    <div class="acciones">
      <a class="btn btn-secundario" href="#/contratos/{ev.id}/documento"><IcoVer aria-hidden="true" />Ver contrato</a>
      <a class="btn btn-secundario" href="#/contratos/{ev.id}/editar"><IcoEditar aria-hidden="true" />Editar</a>
    </div>
  </header>

  <div class="contacto acciones">
    {#if ev.telefono}
      <a class="btn btn-texto btn-chico" href="tel:{ev.telefono}"><IcoTelefono aria-hidden="true" />{ev.telefono}</a>
    {/if}
    {#if mapa}
      <button type="button" class="btn btn-texto btn-chico" onclick={() => abrirExterno(mapa)}><IcoLugar aria-hidden="true" />Cómo llegar</button>
    {/if}
    <button type="button" class="btn btn-texto btn-chico" onclick={() => abrirExterno(calendarDeEvento(ev, almacen.estado.inventario))}><IcoAgendar aria-hidden="true" />Google Calendar</button>
  </div>

  <div class="columnas">
    <section class="pagos" aria-labelledby="t-pagos">
      <h2 id="t-pagos">Pagos</h2>
      <dl class="resumen">
        <div><dt>Total</dt><dd class="num">{dinero(ev.total)}</dd></div>
        <div><dt>Pagado</dt><dd class="num">{dinero(deuda?.totalAbonado)}</dd></div>
        <div class="falta"><dt>Falta</dt><dd class="num">{dinero(deuda?.deudaBase)}</dd></div>
      </dl>
      {#if deuda && deuda.numSanciones > 0}
        <div class="recargo">
          <p><strong>{deuda.numSanciones} {deuda.numSanciones === 1 ? "recargo" : "recargos"} del 10% por atraso</strong>: {dinero(deuda.recargo)}. Con recargos debe {dinero(deuda.totalConRecargo)}.</p>
          <div class="acciones">
            <button type="button" class="btn btn-secundario btn-chico" onclick={() => cambiarRecargos(ev.id, -1)} aria-label="Quitar un recargo">Quitar uno</button>
            <button type="button" class="btn btn-secundario btn-chico" onclick={() => cambiarRecargos(ev.id, 1)} aria-label="Agregar un recargo">Agregar uno</button>
          </div>
        </div>
      {:else if deuda && deuda.deudaBase > 0 && deuda.diasPasados > 0}
        <p class="tenue pequeno">Pasaron {deuda.diasPasados} días del evento. Cada 30 días sin liquidar se suma un recargo del 10%. <button type="button" class="btn btn-texto btn-chico" onclick={() => cambiarRecargos(ev.id, 1)}>Aplicar recargo ahora</button></p>
      {/if}

      {#if pagos.length}
        <ul class="lista-pagos">
          {#each pagos as p, i (i)}
            <li>
              <span class="num fecha">{fechaCorta(p.fecha)}</span>
              <span class="nota-pago">{p.nota || `Pago ${i + 1}`}</span>
              <strong class="num">{dinero(p.monto)}</strong>
              <span class="acciones-pago">
                <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Mandar recibo por WhatsApp" title="Recibo por WhatsApp" onclick={() => abrirExterno(whatsappReciboAbono(ev, almacen.estado.config, i))}><IcoMensaje /></button>
                <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Borrar este pago" title="Borrar" onclick={() => borrarPago(ev.id, i)}><IcoBorrar /></button>
              </span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="tenue pequeno">Todavía no hay pagos registrados.</p>
      {/if}

      <form class="nuevo-pago" onsubmit={guardarPago} novalidate>
        <div class="campo">
          <label for="pago-monto">Registrar pago ($)</label>
          <input id="pago-monto" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={pago.monto} aria-invalid={Boolean(errorPago)} aria-describedby="pago-error" />
        </div>
        <div class="campo">
          <label for="pago-fecha">Fecha</label>
          <input id="pago-fecha" class="entrada" type="date" bind:value={pago.fecha} />
        </div>
        <div class="campo ancho">
          <label for="pago-nota">Nota</label>
          <input id="pago-nota" class="entrada" bind:value={pago.nota} placeholder="Efectivo, transferencia…" />
        </div>
        <span id="pago-error" class="error-campo ancho">{errorPago}</span>
        <div class="acciones ancho">
          <button type="submit" class="btn btn-primario">Guardar pago</button>
          {#if (deuda?.deudaBase ?? 0) > 0}
            <button type="button" class="btn btn-secundario" onclick={() => liquidarContrato(ev.id)}>Pagó todo ({dinero(deuda?.deudaBase)})</button>
            <button type="button" class="btn btn-texto" onclick={() => abrirExterno(whatsappCobroContrato(ev, almacen.estado.config))}><IcoMensaje aria-hidden="true" />Recordar saldo</button>
          {/if}
        </div>
      </form>

      <div class="dinero-extra">
        {#if !editandoDinero}
          <p class="pequeno tenue">
            Inversión {dinero(inversionEfectiva(ev, almacen.estado.paquetes, almacen.estado.config))}, te quedan
            <strong class="num">{dinero(Math.max(0, num(ev.total) - inversionEfectiva(ev, almacen.estado.paquetes, almacen.estado.config)))}</strong> libres.
            <button type="button" class="btn btn-texto btn-chico" onclick={abrirDinero}>Cambiar total o inversión</button>
          </p>
        {:else}
          <div class="rejilla-2">
            <div class="campo"><label for="din-total">Total del contrato ($)</label><input id="din-total" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={dinero_.total} /></div>
            <div class="campo"><label for="din-inv">Inversión ($)</label><input id="din-inv" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={dinero_.inversion} /></div>
          </div>
          <div class="acciones">
            <button type="button" class="btn btn-primario btn-chico" onclick={guardarDinero}>Guardar</button>
            <button type="button" class="btn btn-secundario btn-chico" onclick={() => (editandoDinero = false)}>Cancelar</button>
          </div>
        {/if}
      </div>
    </section>

    <div class="lado">
      <section aria-labelledby="t-prod">
        <h2 id="t-prod">Producción</h2>
        <div class="etapas" role="radiogroup" aria-labelledby="t-prod">
          {#each ETAPAS as et (et.id)}
            <button type="button" role="radio" aria-checked={(ev.estadoMaterial || "pendiente") === et.id} class="etapa" onclick={() => cambiarEtapa(ev.id, et.id)}>
              <span class="punto" aria-hidden="true"></span>
              <span>{et.nombre}</span>
            </button>
          {/each}
        </div>
        {#if ev.estadoMaterial === "entregado" && ev.fechaEntregado}<p class="tenue pequeno">Entregado el {fechaCorta(ev.fechaEntregado)}.</p>{/if}
        <div class="campo">
          <label for="fotos-sel">Fotos seleccionadas por el cliente</label>
          <input id="fotos-sel" class="entrada" bind:value={fotos} placeholder="Códigos o números de foto" onchange={() => editarContrato(ev.id, { fotosSeleccionadas: fotos.trim() })} />
        </div>
        <div class="acciones">
          <button type="button" class="btn btn-secundario btn-chico" aria-pressed={ev.prioridad === "alta"} onclick={() => alternarPrioridad(ev.id)}>
            <IcoPrioridad aria-hidden="true" />{ev.prioridad === "alta" ? "Quitar prioridad" : "Marcar prioridad"}
          </button>
          {#if !ev.esEventoSinContrato}
            <button type="button" class="btn btn-secundario btn-chico" onclick={() => marcarImpreso(ev.id, !ev.impreso)}>{ev.impreso ? "Marcar sin imprimir" : "Marcar como impreso"}</button>
          {/if}
        </div>
      </section>

      <section aria-labelledby="t-sesion">
        <div class="encabezado-seccion">
          <h2 id="t-sesion">Sesión de fotos</h2>
          <button type="button" class="btn btn-texto btn-chico" onclick={() => (dialogoSesion = true)}>{sesionDelContrato ? "Cambiar" : "Agendar"}</button>
        </div>
        {#if sesionDelContrato}
          <p>{fechaLarga(sesionDelContrato.fecha)}, {sesionDelContrato.horaInicio || "16:00"} hrs{sesionDelContrato.lugar ? `, ${sesionDelContrato.lugar}` : ""}</p>
        {:else}
          <p class="tenue pequeno">Sin sesión agendada.</p>
        {/if}
      </section>

      <section aria-labelledby="t-evento">
        <h2 id="t-evento">Evento</h2>
        <dl class="datos">
          <div><dt>Paquete</dt><dd>{ev.paqueteNombre || "Sin paquete"}{ev.horasTotales ? `, ${ev.horasTotales} horas` : ""}</dd></div>
          {#if horario && ev.modoHorario !== "vacio"}<div><dt>Horario</dt><dd>{horario.bloquesTexto || "Por confirmar"}</dd></div>{/if}
          {#if ev.dirCeremonia}<div><dt>Ceremonia</dt><dd>{ev.dirCeremonia}</dd></div>{/if}
          {#if ev.dirRecepcion && ev.dirRecepcion !== "Por confirmar"}<div><dt>Recepción</dt><dd>{ev.dirRecepcion}</dd></div>{/if}
          {#if ev.telefono2}<div><dt>Otro teléfono</dt><dd>{ev.telefono2}</dd></div>{/if}
          {#if ev.equipo && Object.keys(ev.equipo).length}<div><dt>Equipo apartado</dt><dd>{equipoTexto(ev.equipo, almacen.estado.inventario)}</dd></div>{/if}
          {#if ev.fechaCotizacion}<div><dt>Cotizado el</dt><dd>{fechaCorta(ev.fechaCotizacion)}</dd></div>{/if}
        </dl>
        {#if puntos.length}
          <div class="incluye">
            <p class="etiqueta">Incluye</p>
            <ul>
              {#each puntos as p, i (i)}<li><span class="estado" class:estado-marca={p.cat === "VIDEO"}>{p.cat === "FOTO" ? "Foto" : "Video"}</span> {p.texto}</li>{/each}
            </ul>
          </div>
        {/if}
      </section>

      <button type="button" class="btn btn-peligro btn-chico borrar" onclick={borrar}><IcoBorrar aria-hidden="true" />Borrar contrato</button>
    </div>
  </div>

  <SesionDialogo abierto={dialogoSesion} alCerrar={() => (dialogoSesion = false)} sesion={sesionDelContrato} contratoId={ev.id} />
{/if}

<style>
  .volver { margin-left: calc(-1 * var(--space-sm)); margin-bottom: var(--space-xs); }
  .cabeza { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: var(--space-md); }
  .titulo { display: grid; gap: var(--space-2xs); min-width: 0; }
  .meta { display: flex; flex-wrap: wrap; gap: var(--space-2xs) var(--space-md); color: var(--color-ink-2); }
  .marcas { display: flex; flex-wrap: wrap; gap: var(--space-2xs); }
  .marcas:empty { display: none; }
  .contacto { margin: var(--space-sm) 0 var(--space-lg) calc(-1 * var(--space-sm)); }
  .columnas { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: var(--space-xl); align-items: start; }
  .pagos { display: grid; gap: var(--space-md); padding: var(--space-lg); background: var(--color-paper-2); border-radius: var(--radius-card); }
  .resumen { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0; }
  .resumen div { display: grid; gap: var(--space-3xs); }
  .resumen div + div { padding-left: var(--space-md); border-left: 1px solid var(--color-rule); }
  .resumen dt { font-size: var(--text-sm); color: var(--color-ink-2); font-weight: 600; }
  .resumen dd { margin: 0; font-size: var(--text-xl); font-weight: 700; }
  .falta dd { color: var(--color-ink); }
  .recargo { display: grid; gap: var(--space-xs); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-control); background: var(--color-error-weak); color: var(--color-error); font-size: var(--text-sm); }
  .lista-pagos { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .lista-pagos li { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr) auto auto; align-items: center; gap: var(--space-sm); padding: var(--space-2xs) 0; border-bottom: 1px solid var(--color-rule); font-size: var(--text-sm); }
  .fecha { color: var(--color-ink-2); }
  .nota-pago { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .acciones-pago { display: flex; }
  .nuevo-pago { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-sm); }
  .nuevo-pago .ancho { grid-column: 1 / -1; }
  .dinero-extra { display: grid; gap: var(--space-sm); padding-top: var(--space-sm); border-top: 1px solid var(--color-rule); }
  .lado { display: grid; gap: var(--space-xl); }
  .lado section { display: grid; gap: var(--space-sm); }
  .etapas { display: grid; border-top: 1px solid var(--color-rule); }
  .etapa { display: flex; align-items: center; gap: var(--space-sm); min-height: var(--hit); padding: 0 var(--space-xs); border: 0; border-bottom: 1px solid var(--color-rule); background: transparent; color: var(--color-ink-2); font: inherit; text-align: left; cursor: pointer; }
  .punto { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--color-muted); flex-shrink: 0; }
  .etapa[aria-checked="true"] { color: var(--color-ink); font-weight: 600; background: var(--color-accent-weak); }
  .etapa[aria-checked="true"] .punto { border-color: var(--color-accent-strong); background: var(--color-accent-strong); box-shadow: inset 0 0 0 2px var(--color-accent-weak); }
  @media (hover: hover) { .etapa:hover:not([aria-checked="true"]) { background: var(--color-paper-2); color: var(--color-ink); } }
  .datos { margin: 0; display: grid; gap: var(--space-xs); }
  .datos div { display: grid; grid-template-columns: 8rem minmax(0, 1fr); gap: var(--space-sm); font-size: var(--text-sm); }
  .datos dt { color: var(--color-ink-2); font-weight: 600; }
  .datos dd { margin: 0; overflow-wrap: anywhere; }
  .incluye ul { list-style: none; margin: var(--space-xs) 0 0; padding: 0; display: grid; gap: var(--space-xs); font-size: var(--text-sm); }
  .borrar { justify-self: start; }

  @media (max-width: 60rem) {
    .columnas { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 40rem) {
    .pagos { padding: var(--space-md); margin-inline: calc(-1 * var(--space-xs)); }
    .resumen dd { font-size: var(--text-lg); }
    .datos div { grid-template-columns: minmax(0, 1fr); gap: 0; }
    .cabeza .acciones { width: 100%; }
    .cabeza .acciones .btn { flex: 1 1 auto; }
  }
</style>
