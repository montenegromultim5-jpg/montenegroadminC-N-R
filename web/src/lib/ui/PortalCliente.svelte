<script lang="ts">
  // Tarjeta "Portal del cliente": el QR y el enlace con el que el cliente ve en qué va su trabajo.
  // El código se crea la primera vez que se imprime, se comparte o se abre la página.
  import { almacen } from "../datos/almacen.svelte";
  import { asegurarCodigo, portal, portalActivo, urlEstatus } from "../datos/portal.svelte";
  import { primerNombre, enlaceWhatsApp } from "../dominio/texto";
  import { abrirExterno } from "../app/puente";
  import { avisos } from "./avisos.svelte";
  import { qrImagen } from "./qr";
  import { IcoCopiar, IcoExterno, IcoMensaje, IcoQr } from "./iconos";

  interface Props {
    tipo: "contrato" | "nota";
    id: string;
    codigo?: string;
    cliente: string;
    telefono?: string;
    folio?: string;
  }
  let { tipo, id, codigo, cliente, telefono, folio }: Props = $props();

  const encendido = $derived(almacen.estado.config.portalClientes !== false);
  const activo = $derived(portalActivo());
  const url = $derived(activo && codigo ? urlEstatus(codigo) : "");
  const que = $derived(tipo === "contrato" ? "tu evento" : `tu pedido${folio ? ` (nota ${folio})` : ""}`);

  function enlace(): string {
    const c = codigo || asegurarCodigo(tipo, id);
    return c ? urlEstatus(c) : "";
  }

  async function publicarYa() {
    await portal.publicar();
    if (portal.error) avisos.error("No se pudo publicar el estatus: " + portal.error);
  }

  async function whatsapp() {
    const u = enlace();
    if (!u) return;
    void publicarYa();
    const nombre = primerNombre(cliente);
    const negocio = almacen.estado.config.negocio || "Montenegro Multimedia";
    abrirExterno(enlaceWhatsApp(telefono, `Hola${nombre ? " " + nombre : ""}, en este enlace puedes ver en qué va ${que} con ${negocio}:\n${u}`));
  }

  async function copiar() {
    const u = enlace();
    if (!u) return;
    void publicarYa();
    try {
      await navigator.clipboard.writeText(u);
      avisos.mostrar("Enlace copiado.");
    } catch {
      avisos.error("No se pudo copiar. Mantén presionado el enlace para copiarlo.");
    }
  }

  async function ver() {
    const u = enlace();
    if (!u) return;
    await publicarYa();
    abrirExterno(u);
  }
</script>

{#if encendido}
  <section class="tarjeta portal tono-azul" aria-labelledby="t-portal-{id}">
    <div class="cabeza">
      <h2 id="t-portal-{id}" class="con-icono"><span class="insignia chica" aria-hidden="true"><IcoQr /></span>Portal del cliente</h2>
    </div>
    {#if !activo}
      <p class="tenue pequeno">Conecta la nube (Ajustes &gt; Nube) para que {tipo === "contrato" ? "el contrato" : "la nota"} lleve un QR con el que tu cliente vea el avance.</p>
    {:else}
      <div class="cuerpo">
        {#if url}
          <img class="qr" src={qrImagen(url)} alt="Código QR del estatus" width="112" height="112" />
        {:else}
          <span class="qr vacio" aria-hidden="true"><IcoQr /></span>
        {/if}
        <div class="textos">
          <p class="pequeno">Tu cliente escanea el QR {tipo === "contrato" ? "del contrato" : "de la nota"} y ve en qué va {que}{almacen.estado.config.portalSaldo !== false ? " y cuánto le falta pagar" : ""}.</p>
          {#if url}<p class="url mini tenue">{url}</p>{:else}<p class="mini tenue">El código se crea al imprimir o al compartir.</p>{/if}
        </div>
      </div>
      <div class="acciones">
        {#if telefono}<button type="button" class="btn btn-suave btn-chico tono-verde" onclick={whatsapp}><IcoMensaje aria-hidden="true" />Enviar por WhatsApp</button>{/if}
        <button type="button" class="btn btn-secundario btn-chico" onclick={copiar}><IcoCopiar aria-hidden="true" />Copiar enlace</button>
        <button type="button" class="btn btn-texto btn-chico" onclick={ver}><IcoExterno aria-hidden="true" />Ver como cliente</button>
      </div>
    {/if}
  </section>
{/if}

<style>
  .portal { display: grid; gap: var(--space-sm); padding: var(--space-md) var(--space-lg); }
  .con-icono { display: flex; align-items: center; gap: var(--space-xs); }
  .cuerpo { display: flex; gap: var(--space-md); align-items: center; }
  .qr { width: 112px; height: 112px; flex-shrink: 0; border-radius: var(--radius-control); border: 1px solid var(--color-line); image-rendering: pixelated; background: #ffffff; }
  .qr.vacio { display: grid; place-items: center; color: var(--color-muted); border-style: dashed; }
  .qr.vacio :global(svg) { width: 40px; height: 40px; }
  .textos { display: grid; gap: var(--space-2xs); min-width: 0; }
  .url { overflow-wrap: anywhere; }
  .mini { font-size: var(--text-xs); }
  @media (max-width: 40rem) {
    .portal { padding: var(--space-md); }
    .qr { width: 96px; height: 96px; }
  }
</style>
