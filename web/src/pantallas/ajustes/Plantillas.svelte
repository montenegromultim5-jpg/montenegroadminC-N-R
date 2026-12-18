<script lang="ts">
  // Textos de los dos contratos: se editan aquí o se traen de Google Docs. Las etiquetas entre
  // corchetes ([cliente], [total]...) se reemplazan con los datos de cada contrato al imprimir.
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { nuevoContratoVacio } from "../../lib/datos/acciones";
  import { fechaLocalISO } from "../../lib/dominio/fechas";
  import { convertirTextoGoogleDocEnPlantillaDinamica } from "../../lib/dominio/plantillas";
  import { CONTRATO_1_DEFAULT, CONTRATO_2_DEFAULT } from "../../lib/dominio/predeterminados";
  import type { Evento } from "../../lib/dominio/tipos";
  import { abrirExterno, ES_APP, guardarArchivo } from "../../lib/app/puente";
  import ContratoDoc from "../../impresion/ContratoDoc.svelte";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import Dialogo from "../../lib/ui/Dialogo.svelte";
  import { IcoDescargar, IcoExterno, IcoSubir, IcoVer } from "../../lib/ui/iconos";

  let n = $state<1 | 2>(1);
  let area: HTMLTextAreaElement | undefined = $state();
  let archivo: HTMLInputElement | undefined = $state();
  let trayendo = $state(false);
  let mensaje = $state("");
  let previa = $state(false);

  const llave = $derived(n === 1 ? "plantilla1" : "plantilla2");
  const llaveUrl = $derived(n === 1 ? "gdocUrl1" : "gdocUrl2");
  const texto = $derived(almacen.estado.config[llave]);

  const ETIQUETAS: { tag: string; que: string; solo?: 1 | 2 }[] = [
    { tag: "[cliente]", que: "Nombre del cliente" },
    { tag: "[telefono]", que: "Teléfono" },
    { tag: "[telefono2]", que: "Segundo teléfono" },
    { tag: "[fecha_evento]", que: "Fecha del evento" },
    { tag: "[fecha_cotizacion]", que: "Fecha del contrato" },
    { tag: "[lugar]", que: "Lugar o municipio" },
    { tag: "[direccion_ceremonia]", que: "Dirección de la ceremonia" },
    { tag: "[direccion_recepcion]", que: "Dirección del salón" },
    { tag: "[bloques_horario]", que: "Horario por bloques" },
    { tag: "[horas_totales]", que: "Horas de servicio" },
    { tag: "[paquete]", que: "Nombre del paquete" },
    { tag: "[descripcion_servicio]", que: "Cuadro de lo que incluye" },
    { tag: "[equipo]", que: "Equipo apartado" },
    { tag: "[total]", que: "Total" },
    { tag: "[anticipo]", que: "Anticipo" },
    { tag: "[saldo]", que: "Saldo" },
    { tag: "[firmas_contrato_1]", que: "Firmas", solo: 1 },
    { tag: "[negocio]", que: "Tu negocio" },
    { tag: "[representante]", que: "Quien firma" },
  ];

  function poner(valor: string) {
    almacen.estado.config[llave] = valor;
    almacen.guardar();
  }

  function insertar(tag: string) {
    const ta = area;
    if (!ta) return;
    const ini = ta.selectionStart ?? ta.value.length;
    const fin = ta.selectionEnd ?? ini;
    poner(ta.value.slice(0, ini) + tag + ta.value.slice(fin));
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = ini + tag.length;
    });
  }

  function idDeDocumento(u: string): string {
    const t = (u || "").trim();
    const m = t.match(/\/document\/d\/([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    return /^[a-zA-Z0-9_-]{20,}$/.test(t) ? t : "";
  }

  function conDeshacer(antes: string, mensajeAviso: string) {
    const cual = llave;
    avisos.conDeshacer(mensajeAviso, () => {
      almacen.estado.config[cual] = antes;
      almacen.guardar();
    });
  }

  async function traerDeGoogle() {
    const id = idDeDocumento(almacen.estado.config[llaveUrl] || "");
    if (!id) {
      mensaje = "Pega el enlace de tu documento de Google Docs.";
      document.getElementById("pl-url")?.focus();
      return;
    }
    trayendo = true;
    mensaje = "Trayendo el texto de Google Docs…";
    try {
      const r = await fetch(`https://docs.google.com/document/d/${id}/export?format=txt`);
      if (!r.ok) throw new Error(String(r.status));
      const t = (await r.text()).replace(/^﻿/, "").trim();
      if (!t) throw new Error("vacío");
      const antes = texto;
      poner(convertirTextoGoogleDocEnPlantillaDinamica(t, n));
      mensaje = "";
      conDeshacer(antes, `Contrato ${n} actualizado con el texto de Google Docs.`);
    } catch {
      mensaje = 'No se pudo leer el documento. En Google Docs, toca Compartir y elige “Cualquier persona con el enlace puede ver”.';
    } finally {
      trayendo = false;
    }
  }

  async function alElegirTxt(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    const antes = texto;
    poner((await f.text()).replace(/^﻿/, ""));
    conDeshacer(antes, `Contrato ${n} cargado desde ${f.name}.`);
  }

  async function descargarTxt() {
    try {
      await guardarArchivo(`contrato_${n}_montenegro.txt`, new Blob([texto], { type: "text/plain;charset=utf-8" }));
    } catch (e) {
      avisos.error("No se pudo guardar el archivo: " + (e as Error).message);
    }
  }

  function restaurar() {
    const antes = texto;
    poner(n === 1 ? CONTRATO_1_DEFAULT : CONTRATO_2_DEFAULT);
    conDeshacer(antes, `Se restauró el texto original del contrato ${n}.`);
  }

  // Para la vista previa: el próximo contrato, o uno de ejemplo
  const ejemplo = $derived.by((): Evento => {
    const hoy = fechaLocalISO();
    const proximo = almacen.estado.eventos.find((ev) => ev.fecha >= hoy && !ev.esEventoSinContrato);
    if (proximo) return proximo;
    return { ...nuevoContratoVacio(hoy), cliente: "Cliente de ejemplo", telefono: "7130000000", lugar: "Tenancingo", dirRecepcion: "Salón de ejemplo" };
  });
</script>

<p class="tenue">Hay dos hojas: el contrato principal (siempre cabe en una hoja) y los términos y condiciones con la tabla de pagos.</p>

<div class="segmentado" role="group" aria-label="Qué contrato editar">
  <button type="button" aria-pressed={n === 1} onclick={() => { n = 1; mensaje = ""; }}>Contrato principal</button>
  <button type="button" aria-pressed={n === 2} onclick={() => { n = 2; mensaje = ""; }}>Términos y condiciones</button>
</div>

<section class="google" aria-labelledby="t-google">
  <h3 id="t-google">Traer de Google Docs</h3>
  <div class="con-boton">
    <div class="campo">
      <label for="pl-url" class="sr">Enlace del documento de Google Docs</label>
      <input id="pl-url" class="entrada" type="url" inputmode="url" placeholder="https://docs.google.com/document/d/…" bind:value={almacen.estado.config[llaveUrl]} oninput={() => almacen.guardar()} />
    </div>
    <button type="button" class="btn btn-secundario" onclick={traerDeGoogle} disabled={trayendo} aria-busy={trayendo}>{trayendo ? "Trayendo…" : "Traer texto"}</button>
  </div>
  <p class="pequeno tenue" role="status">{mensaje || "Escribe tu contrato en Google Docs con huecos ( ) y aquí se convierten en los datos del cliente."}</p>
  {#if almacen.estado.config[llaveUrl]}
    <a class="liga pequeno" href={almacen.estado.config[llaveUrl]} target="_blank" rel="noopener" onclick={(e) => { if (ES_APP) { e.preventDefault(); abrirExterno(almacen.estado.config[llaveUrl]); } }}>Abrir el documento <IcoExterno aria-hidden="true" class="ico-liga" /></a>
  {/if}
</section>

<div class="campo">
  <label for="pl-texto">Texto del {n === 1 ? "contrato principal" : "documento de términos y condiciones"}</label>
  <textarea id="pl-texto" class="entrada texto" bind:this={area} value={texto} oninput={(e) => poner(e.currentTarget.value)} spellcheck="true"></textarea>
  <span class="ayuda">Se guarda al escribir. Toca una etiqueta para ponerla donde está el cursor.</span>
</div>

<div class="etiquetas" role="group" aria-label="Etiquetas que se llenan solas">
  {#each ETIQUETAS.filter((e) => !e.solo || e.solo === n) as e (e.tag)}
    <button type="button" class="etiqueta" onclick={() => insertar(e.tag)}><code>{e.tag}</code><span>{e.que}</span></button>
  {/each}
</div>

<div class="acciones">
  <button type="button" class="btn btn-primario" onclick={() => (previa = true)}><IcoVer aria-hidden="true" />Vista previa</button>
  <button type="button" class="btn btn-secundario" onclick={() => archivo?.click()}><IcoSubir aria-hidden="true" />Cargar .txt</button>
  <button type="button" class="btn btn-secundario" onclick={descargarTxt}><IcoDescargar aria-hidden="true" />Descargar .txt</button>
  <button type="button" class="btn btn-texto" onclick={restaurar}>Restaurar el original</button>
  <input type="file" accept=".txt,text/plain" hidden bind:this={archivo} onchange={alElegirTxt} />
</div>

<Dialogo abierto={previa} titulo="Vista previa con {ejemplo.cliente}" ancho alCerrar={() => (previa = false)}>
  <div class="mesa">
    <div class="hoja">
      <ContratoDoc evento={ejemplo} vista={n === 1 ? "c1" : "c2"} config={almacen.estado.config} paquetes={almacen.estado.paquetes} inventario={almacen.estado.inventario} />
    </div>
  </div>
</Dialogo>

<style>
  .google { display: grid; gap: var(--space-xs); }
  .google h3 { font-size: var(--text-md); }
  .con-boton { display: flex; gap: var(--space-xs); align-items: start; }
  .con-boton .campo { flex: 1; }
  :global(.ico-liga) { width: 14px; height: 14px; vertical-align: -2px; }
  .texto { min-height: 22rem; font-size: var(--text-sm); line-height: 1.55; }
  .etiquetas { display: flex; flex-wrap: wrap; gap: var(--space-2xs); }
  .etiqueta { display: inline-grid; gap: var(--space-3xs); justify-items: start; padding: var(--space-2xs) var(--space-xs); border: 1px solid var(--color-rule); border-radius: var(--radius-small); background: var(--color-paper); color: var(--color-ink); font: inherit; text-align: left; cursor: pointer; }
  .etiqueta code { font-size: var(--text-xs); font-weight: 600; color: var(--color-accent-strong); }
  .etiqueta span { font-size: var(--text-xs); color: var(--color-ink-2); }
  .etiqueta:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  @media (hover: hover) { .etiqueta:hover { background: var(--color-paper-2); border-color: var(--color-muted); } }
  .mesa { padding: var(--space-sm); background: var(--color-paper-3); border-radius: var(--radius-control); overflow: auto; }
  .hoja { width: 199.9mm; padding: 8mm; margin: 0 auto; background: var(--print-paper); zoom: 0.7; }
  @media (max-width: 40rem) {
    .hoja { zoom: 0.42; }
    .con-boton { flex-wrap: wrap; }
    .con-boton .btn { flex: 1 1 auto; }
  }
</style>
