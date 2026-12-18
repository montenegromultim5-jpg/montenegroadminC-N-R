<script lang="ts">
  // Nota de venta de 10 x 15 cm. En papel 4x6 va una por hoja; en carta, original y copia lado a lado.
  import logo from "../assets/logo-montenegro.png";
  import { dinero, num } from "../lib/dominio/dinero";
  import { totalesNota } from "../lib/dominio/notas";
  import type { Config, Nota } from "../lib/dominio/tipos";
  import { portalActivo, urlEstatus } from "../lib/datos/portal.svelte";
  import { qrImagen } from "../lib/ui/qr";

  interface Props {
    nota: Nota;
    config: Config;
    copias?: 1 | 2;
    papel?: "4x6" | "letter";
  }
  let { nota, config, copias = 2, papel = "4x6" }: Props = $props();

  const t = $derived(totalesNota(nota.items, nota.descuento, nota.anticipo));
  const tipos = $derived(copias === 2 ? ["Original, cliente", `Copia, ${config.negocio}`] : ["Original, cliente"]);
  const telefonoNegocio = $derived((config.contacto.match(/\d{10}/) || [""])[0]);
  const correo = $derived((config.contacto.match(/[^\s|]+@[^\s|]+/) || [""])[0]);
  // QR para que el cliente vea en qué va su pedido (si la nota todavía no tiene código, se le da al imprimir)
  const conQr = $derived(portalActivo());
  const urlQr = $derived(conQr && nota.codigoCliente ? urlEstatus(nota.codigoCliente, config) : "");
</script>

<div class="notas" class:carta={papel === "letter"}>
  {#each tipos as tipo (tipo)}
    <article class="nota">
      <header class="cabeza">
        <div class="marca">
          <img src={logo} alt="" width="96" height="32" />
          <div>
            <p class="negocio">{config.negocio}</p>
            <p class="sub">{config.representante}</p>
            <p class="sub">{config.domicilio}{telefonoNegocio ? `, tel. ${telefonoNegocio}` : ""}</p>
          </div>
        </div>
        <div class="folio">
          <p class="folio-num">Folio {nota.folio}</p>
          <p class="sub">Fecha: {nota.fecha}</p>
          <p class="copia">{tipo}</p>
        </div>
      </header>
      <div class="cliente">
        <p><strong>Cliente:</strong> {nota.cliente || "Mostrador"}{#if nota.telefono}, <strong>tel.</strong> {nota.telefono}{/if}</p>
        {#if nota.direccion}<p><strong>Evento o detalle:</strong> {nota.direccion}</p>{/if}
      </div>
      <table>
        <thead><tr><th class="c">Cant.</th><th>Concepto</th><th class="d">P. unit.</th><th class="d">Importe</th></tr></thead>
        <tbody>
          {#each nota.items as it, i (i)}
            <tr><td class="c">{num(it.cant)}</td><td>{it.desc}</td><td class="d">{dinero(it.precio)}</td><td class="d fuerte">{dinero((num(it.cant) || 1) * num(it.precio))}</td></tr>
          {:else}
            <tr><td colspan="4" class="c">Sin productos</td></tr>
          {/each}
        </tbody>
      </table>
      <footer class="pie">
        <div class="totales">
          {#if conQr}
            <div class="qr-bloque">
              {#if urlQr}<img src={qrImagen(urlQr)} alt="" width="64" height="64" />{:else}<span class="qr-vacio">QR</span>{/if}
              <span>Escanea y ve el avance de tu pedido</span>
            </div>
          {/if}
          <div class="nota-texto">
            {#if nota.notas}<p><strong>Nota:</strong> {nota.notas}</p>{/if}
            <p class="firma">Firma de conformidad</p>
          </div>
          <dl>
            {#if t.descuento > 0}
              <div><dt>Subtotal</dt><dd>{dinero(t.subtotal)}</dd></div>
              <div><dt>Descuento{nota.motivoDescuento ? ` (${nota.motivoDescuento})` : ""}</dt><dd>-{dinero(t.descuento)}</dd></div>
            {/if}
            <div><dt>Total</dt><dd>{dinero(t.total)}</dd></div>
            <div><dt>A cuenta</dt><dd>{dinero(t.anticipo)}</dd></div>
            <div class="resta"><dt>Resta</dt><dd>{dinero(t.saldo)} MXN</dd></div>
          </dl>
        </div>
        <p class="contacto">{config.negocio}{correo ? `, ${correo}` : ""}</p>
      </footer>
    </article>
  {/each}
</div>

<style>
  .notas { display: grid; gap: 6mm; justify-content: center; color: var(--print-ink); font-family: var(--font-print); }
  .notas.carta { grid-auto-flow: column; padding-top: 4mm; }
  .nota { width: 100mm; height: 150mm; padding: 4.5mm 5mm; display: flex; flex-direction: column; background: var(--print-paper); border: 0.4mm solid var(--print-ink); border-radius: 1.2mm; overflow: hidden; break-inside: avoid; }
  .notas:not(.carta) .nota + .nota { break-before: page; page-break-before: always; }
  p { margin: 0; max-width: none; }
  .cabeza { display: flex; justify-content: space-between; align-items: flex-start; gap: 3mm; padding-bottom: 2mm; margin-bottom: 2mm; border-bottom: 0.4mm solid var(--print-accent); }
  .marca { display: flex; gap: 2mm; align-items: center; }
  .marca img { width: 20mm; height: auto; }
  .negocio { font-size: 8.4pt; font-weight: 800; line-height: 1.1; }
  .sub { font-size: 6.4pt; color: var(--print-ink-2); line-height: 1.25; }
  .folio { text-align: right; }
  .folio-num { font-size: 8.4pt; font-weight: 800; }
  .copia { display: inline-block; margin-top: 0.8mm; padding: 0.5mm 1.8mm; border: 0.3mm solid var(--print-ink); border-radius: 0.8mm; font-size: 6pt; font-weight: 700; }
  .cliente { font-size: 7pt; line-height: 1.35; padding: 1.6mm 2mm; margin-bottom: 2mm; border: 0.25mm solid var(--print-rule); border-radius: 0.8mm; }
  table { width: 100%; border-collapse: collapse; font-size: 6.8pt; }
  th { text-align: left; font-weight: 700; padding: 1mm 1.2mm; border-bottom: 0.35mm solid var(--print-ink); }
  td { padding: 1mm 1.2mm; border-bottom: 0.2mm solid var(--print-rule); vertical-align: top; }
  .c { text-align: center; }
  .d { text-align: right; white-space: nowrap; }
  .fuerte { font-weight: 700; }
  .pie { margin-top: auto; }
  .totales { display: flex; justify-content: space-between; align-items: flex-end; gap: 3mm; padding-top: 1.8mm; border-top: 0.4mm solid var(--print-ink); font-size: 7pt; }
  .nota-texto { flex: 1; min-width: 0; max-width: 46mm; font-size: 6.4pt; color: var(--print-ink-2); }
  .firma { margin-top: 6mm; padding-top: 1mm; border-top: 0.25mm solid var(--print-ink-2); text-align: center; width: 100%; max-width: 38mm; }
  .qr-bloque { display: grid; justify-items: center; gap: 0.6mm; width: 19mm; flex-shrink: 0; font-size: 5.2pt; line-height: 1.15; text-align: center; color: var(--print-ink); font-weight: 700; }
  .qr-bloque img, .qr-vacio { width: 17mm; height: 17mm; image-rendering: pixelated; }
  .qr-vacio { display: grid; place-items: center; border: 0.3mm dashed var(--print-ink-2); color: var(--print-ink-2); font-size: 7pt; }
  dl { margin: 0; display: grid; gap: 0.4mm; text-align: right; }
  dl div { display: flex; justify-content: flex-end; gap: 2mm; }
  dt { color: var(--print-ink-2); }
  dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; min-width: 16mm; }
  .resta { font-size: 8.4pt; margin-top: 0.8mm; }
  .resta dt, .resta dd { color: var(--print-ink); font-weight: 800; }
  .contacto { margin-top: 1.6mm; text-align: center; font-size: 5.8pt; color: var(--print-ink-2); }

  @media print {
    .notas:not(.carta) { gap: 0; }
    .notas:not(.carta) .nota { width: 96mm; height: 144mm; margin: 2mm auto; border-width: 0.3mm; }
    /* En carta caben original y copia lado a lado: 96 + 6 + 96 mm dentro de los 199.9 mm útiles */
    .notas.carta .nota { width: 96mm; height: 144mm; border-width: 0.3mm; }
  }
</style>
