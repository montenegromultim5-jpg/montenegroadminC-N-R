<script lang="ts">
  // Contrato impreso: hoja 1 (contrato principal, siempre en una hoja) y hoja 2 (términos y condiciones con la tabla de pagos).
  import logo from "../assets/logo-montenegro.png";
  import marcaAgua from "../assets/marca-agua.png";
  import { pagosDe } from "../lib/dominio/contratos";
  import { dinero, num } from "../lib/dominio/dinero";
  import { densidadHoja1, nombrePaquete, segmentosContrato } from "../lib/dominio/plantillas";
  import { extraerPuntosDeTexto } from "../lib/dominio/puntos";
  import type { Config, Equipo, Evento, Paquete } from "../lib/dominio/tipos";
  import { portalActivo, urlEstatus } from "../lib/datos/portal.svelte";
  import { qrImagen } from "../lib/ui/qr";

  interface Props {
    evento: Evento;
    config: Config;
    paquetes: Paquete[];
    inventario: Equipo[];
    vista?: "ambos" | "c1" | "c2";
  }
  let { evento, config, paquetes, inventario, vista = "ambos" }: Props = $props();

  const ctx = $derived({ config, paquetes, inventario });
  const seg1 = $derived(segmentosContrato(config.plantilla1, 1, evento, ctx));
  const seg2 = $derived(segmentosContrato(config.plantilla2, 2, evento, ctx));
  const puntos = $derived(extraerPuntosDeTexto(evento.detalles || ""));
  const fotos = $derived(puntos.filter((p) => p.cat === "FOTO"));
  const videos = $derived(puntos.filter((p) => p.cat === "VIDEO"));
  const paquete = $derived(nombrePaquete(evento, paquetes));
  const cliente = $derived(evento.cliente || "___________________________");
  const pagos = $derived(pagosDe(evento));
  const filasVacias = $derived(Math.max(3, 6 - pagos.length));
  const densidad = $derived(densidadHoja1(evento));

  // Ajuste fino: si la hoja 1 no cabe en una carta, se compacta un nivel más (hasta 3) y al final se reduce
  let hoja1: HTMLElement | undefined = $state();
  let extra = $state(0);
  let escala = $state(1);
  const ALTO_HOJA = 935; // px de contenido útil en carta con márgenes de 8 mm

  $effect(() => {
    void evento;
    void densidad;
    extra = 0;
    escala = 1;
    requestAnimationFrame(ajustar);
  });

  function ajustar() {
    if (!hoja1 || hoja1.offsetHeight === 0) return;
    if (hoja1.scrollHeight > ALTO_HOJA && densidad + extra < 3) {
      extra++;
      requestAnimationFrame(ajustar);
      return;
    }
    if (hoja1.scrollHeight > ALTO_HOJA) escala = Math.max(0.7, Math.floor((ALTO_HOJA / hoja1.scrollHeight) * 100) / 100);
  }

  // Cada renglón es su propio bloque: al pasar de hoja (impresión o PDF) se mueve completo y no queda partido
  function renglones(texto: string): string[] {
    const ls = texto.split("\n");
    if (ls.length > 1 && ls[ls.length - 1] === "") ls.pop();
    return ls;
  }

  const encabezados = { 1: "Contrato principal", 2: "Términos y condiciones" };
  const contacto = $derived(config.contacto || "");
  // QR para que el cliente vea el avance de su material (va en la primera hoja que se imprime)
  const conQr = $derived(portalActivo());
  const urlQr = $derived(conQr && evento.codigoCliente ? urlEstatus(evento.codigoCliente, config) : "");
</script>

{#snippet membrete(sub: string, qr: boolean)}
  <header class="membrete">
    <img class="logo" src={logo} alt={config.negocio} width="150" height="50" />
    <div class="datos">
      <p class="sub">{sub}</p>
      <p>{config.representante}, {config.domicilio}</p>
      <p>{contacto}</p>
    </div>
    {#if qr && conQr}
      <div class="qr-bloque">
        {#if urlQr}<img src={qrImagen(urlQr)} alt="" width="72" height="72" />{:else}<span class="qr-vacio">QR</span>{/if}
        <span>Escanea y ve el avance de tu evento</span>
      </div>
    {/if}
  </header>
{/snippet}

{#snippet incluye()}
  <section class="incluye">
    <p class="incluye-titulo">Lo que incluye el paquete ({paquete})</p>
    <div class="incluye-columnas">
      <div>
        <p class="col-titulo">Fotografía</p>
        <ol>
          {#each fotos as p, i (i)}<li>{p.texto}</li>{:else}<li class="sin">No aplica</li>{/each}
        </ol>
      </div>
      <div>
        <p class="col-titulo">Video</p>
        <ol>
          {#each videos as p, i (i)}<li>{p.texto}</li>{:else}<li class="sin">No aplica</li>{/each}
        </ol>
      </div>
    </div>
  </section>
{/snippet}

{#snippet firmas()}
  <section class="firmas">
    <p class="firmas-titulo">Firmas de conformidad</p>
    <div class="firmas-columnas">
      <div><span class="linea"></span><strong>El prestador de servicios</strong><span>{config.representante}</span><span>{config.negocio}</span></div>
      <div><span class="linea"></span><strong>El cliente</strong><span>{cliente}</span><span>Nombre y firma</span></div>
    </div>
  </section>
{/snippet}

{#snippet cuerpo(segs: typeof seg1)}
  <div class="texto">
    {#each segs as s, i (i)}
      {#if s.tipo === "texto"}
        {#each renglones(s.texto) as r, j (j)}<span class="renglon">{r || "\u00a0"}</span>{/each}
      {:else if s.tipo === "incluye"}{@render incluye()}{:else}{@render firmas()}{/if}
    {/each}
  </div>
{/snippet}

<div class="contrato">
  {#if vista !== "c2"}
    <article class="hoja hoja-1 densidad-{Math.min(3, densidad + extra)}" bind:this={hoja1} style:zoom={escala < 1 ? escala : undefined}>
      <img class="marca-agua" src={marcaAgua} alt="" aria-hidden="true" width="180" height="180" />
      {@render membrete(encabezados[1], true)}
      {@render cuerpo(seg1)}
    </article>
  {/if}
  {#if vista !== "c1"}
    <article class="hoja hoja-2" class:salto={vista === "ambos"}>
      <img class="marca-agua" src={marcaAgua} alt="" aria-hidden="true" width="180" height="180" />
      {@render membrete(encabezados[2], vista === "c2")}
      {@render cuerpo(seg2)}
      <section class="pagos">
        <p class="incluye-titulo">Control de anticipo y abonos (total del paquete: {dinero(evento.total)} MXN)</p>
        <table>
          <thead><tr><th>Fecha de pago</th><th>Monto abonado</th><th>Saldo después del pago</th><th>Firma de recibido</th></tr></thead>
          <tbody>
            {#each pagos as p, i (i)}
              {@const resta = Math.max(0, num(evento.total) - pagos.slice(0, i + 1).reduce((s, a) => s + num(a.monto), 0))}
              <tr><td>{p.fecha}</td><td>{dinero(p.monto)} MXN{#if p.nota}<br /><small>{p.nota}</small>{/if}</td><td>{dinero(resta)} MXN</td><td></td></tr>
            {/each}
            {#each Array(filasVacias) as _, i (i)}<tr class="vacia"><td></td><td></td><td></td><td></td></tr>{/each}
          </tbody>
        </table>
      </section>
      {@render firmas()}
    </article>
  {/if}
</div>

<style>
  .contrato { color: var(--print-ink); font-family: var(--font-print); }
  .hoja { position: relative; background: var(--print-paper); font-size: 9.6pt; line-height: 1.42; overflow: hidden; }
  .hoja.salto { break-before: page; page-break-before: always; }
  .marca-agua { position: absolute; top: 50%; left: 50%; width: 360px; height: auto; transform: translate(-50%, -50%); opacity: 0.07; pointer-events: none; }
  .membrete { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 6mm; padding-bottom: 2.5mm; margin-bottom: 3mm; border-bottom: 0.6mm solid var(--print-accent); }
  .logo { width: 44mm; height: auto; }
  .datos { flex: 1; text-align: right; font-size: 7.6pt; line-height: 1.35; color: var(--print-ink-2); }
  .qr-bloque { display: grid; justify-items: center; gap: 0.5mm; width: 22mm; flex-shrink: 0; margin-left: -2mm; font-size: 5.6pt; line-height: 1.15; text-align: center; font-weight: 700; color: var(--print-ink); }
  .qr-bloque img, .qr-vacio { width: 18mm; height: 18mm; image-rendering: pixelated; }
  .qr-vacio { display: grid; place-items: center; border: 0.3mm dashed var(--print-ink-2); color: var(--print-ink-2); font-size: 7pt; }
  .datos p { margin: 0; max-width: none; }
  .sub { font-size: 9pt; font-weight: 700; color: var(--print-ink); }
  .texto { position: relative; white-space: pre-wrap; overflow-wrap: break-word; }
  .renglon { display: block; break-inside: avoid; }
  .membrete, .incluye, .pagos { break-inside: avoid; }
  .incluye, .pagos { white-space: normal; margin: 2mm 0; padding: 2mm 3mm; border: 0.3mm solid var(--print-rule); border-radius: 1.5mm; }
  .incluye-titulo { margin: 0 0 1.5mm; font-weight: 700; font-size: 9pt; max-width: none; }
  .incluye-columnas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4mm; }
  .col-titulo { margin: 0 0 1mm; font-weight: 700; color: var(--print-accent); }
  .incluye ol { margin: 0; padding-left: 5mm; }
  .incluye li { margin-bottom: 0.6mm; font-weight: 600; }
  .incluye li.sin { list-style: none; margin-left: -5mm; color: var(--print-ink-2); font-weight: 400; }
  .firmas { white-space: normal; margin-top: 6mm; break-inside: avoid; }
  .firmas-titulo { margin: 0 0 9mm; text-align: center; font-weight: 700; max-width: none; }
  .firmas-columnas { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; text-align: center; }
  .firmas-columnas div { display: grid; gap: 0.5mm; font-size: 8.4pt; }
  .linea { display: block; border-top: 0.3mm solid var(--print-ink); margin-bottom: 1mm; }
  .pagos table { width: 100%; border-collapse: collapse; font-size: 8.4pt; }
  .pagos th, .pagos td { border: 0.25mm solid var(--print-rule); padding: 1.2mm 1.5mm; text-align: center; vertical-align: middle; }
  .pagos th { font-weight: 700; }
  .pagos tr.vacia td { height: 6.5mm; }
  .pagos small { color: var(--print-ink-2); }

  /* Hoja 1 más compacta cuando lleva muchos puntos o bloques */
  .densidad-1 { font-size: 9.1pt; line-height: 1.36; }
  .densidad-2 { font-size: 8.6pt; line-height: 1.3; }
  .densidad-2 .incluye li { margin-bottom: 0.2mm; }
  .densidad-3 { font-size: 8.1pt; line-height: 1.24; }
  .densidad-3 .incluye { padding: 1.5mm 2mm; }
  .densidad-3 .incluye li { margin-bottom: 0; }
  .densidad-3 .firmas { margin-top: 4mm; }
  .densidad-3 .firmas-titulo { margin-bottom: 7mm; }
</style>
