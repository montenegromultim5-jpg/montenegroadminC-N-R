<script lang="ts">
  // Nube (Firebase): mismos datos en la computadora y el teléfono. Inicio de sesión opcional
  // para que solo tú puedas leer y escribir tus datos.
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { leerConfigNube } from "../../lib/datos/nube";
  import { plural } from "../../lib/dominio/texto";
  import { IcoNube, IcoSeguro, IcoSinNube, IcoSincronizando } from "../../lib/ui/iconos";

  const nube = $derived(almacen.nube);
  let texto = $state(almacen.textoNube());
  const cfg = $derived(leerConfigNube(texto));
  let conectando = $state(false);
  let errorTexto = $state("");

  const titulo = $derived(
    nube.estado === "en-linea" ? "Sincronizado" :
    nube.estado === "sincronizando" ? "Subiendo cambios…" :
    nube.estado === "conectando" ? "Conectando…" :
    nube.estado === "local" ? "Solo en este dispositivo" :
    nube.estado === "error" ? "La nube rechazó el acceso" : "Sin conexión",
  );

  function hace(ms: number): string {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return "hace unos segundos";
    const m = Math.round(s / 60);
    if (m < 60) return `hace ${plural(m, "minuto", "minutos")}`;
    return `hace ${plural(Math.round(m / 60), "hora", "horas")}`;
  }

  async function conectar() {
    errorTexto = "";
    if (!cfg) {
      errorTexto = "No reconozco esa dirección. Pega la URL que termina en firebaseio.com o el bloque firebaseConfig.";
      document.getElementById("nb-texto")?.focus();
      return;
    }
    conectando = true;
    await almacen.conectar(texto);
    conectando = false;
  }

</script>

<p class="tenue">Con la nube, la computadora y el teléfono ven y guardan los mismos datos. Sin señal, todo se guarda en el dispositivo y se sube al volver la conexión.</p>

<div class="estado-nube pozo" data-estado={nube.estado} role="status">
  <span class="icono">
    {#if nube.estado === "en-linea"}<IcoNube aria-hidden="true" />{:else if nube.estado === "sincronizando" || nube.estado === "conectando"}<IcoSincronizando aria-hidden="true" />{:else}<IcoSinNube aria-hidden="true" />{/if}
  </span>
  <span class="textos">
    <strong>{titulo}</strong>
    {#if nube.estado !== "en-linea" && nube.estado !== "local"}<span class="pequeno">{nube.detalle}</span>{/if}
    {#if nube.ultima}<span class="pequeno tenue">Último cambio recibido o enviado {hace(nube.ultima)}.</span>{/if}
    {#if nube.url}<span class="pequeno tenue url">{nube.url}</span>{/if}
  </span>
</div>

{#if almacen.cuenta}
<section class="seccion" aria-labelledby="t-conexion">
  <h3 id="t-conexion">Conexión</h3>
  <p class="tenue pequeno">Tu cuenta usa la base <span class="url">{almacen.cuenta.servidor}</span>. Para usar otra, cierra sesión en Ajustes &gt; Cuentas.</p>
  <div class="acciones"><button type="button" class="btn btn-secundario" onclick={() => almacen.conectar()}>Volver a conectar</button></div>
</section>
{:else}
<section class="seccion" aria-labelledby="t-conexion">
  <h3 id="t-conexion">Conexión</h3>
  <div class="campo">
    <label for="nb-texto">Dirección de tu base de datos de Firebase</label>
    <textarea id="nb-texto" class="entrada" rows="3" bind:value={texto} spellcheck="false" autocapitalize="off" aria-invalid={Boolean(errorTexto)}></textarea>
    <span class={errorTexto ? "error-campo" : "ayuda"}>{errorTexto || "La URL (termina en firebaseio.com), el bloque firebaseConfig completo o solo el nombre del proyecto."}</span>
  </div>
  <div class="acciones">
    <button type="button" class="btn btn-primario" onclick={conectar} disabled={conectando} aria-busy={conectando}>{conectando ? "Conectando…" : nube.estado === "local" ? "Conectar" : "Volver a conectar"}</button>
    {#if nube.estado !== "local"}<button type="button" class="btn btn-secundario" onclick={() => almacen.desconectar()}>Desconectar este dispositivo</button>{/if}
  </div>
</section>

{/if}

<section class="seccion" aria-labelledby="t-seguridad">
  <h3 id="t-seguridad"><IcoSeguro aria-hidden="true" class="ico-titulo" />Proteger con contraseña</h3>
  {#if almacen.cuenta}
    <p>Entraste como <strong>{almacen.cuenta.correo}</strong> ({almacen.cuenta.rol === "admin" ? "administrador" : "colaborador"}).</p>
  {:else}
    <p class="tenue pequeno">Recomendado. Sin contraseña, cualquiera que conozca la dirección de tu base podría leer tus datos.</p>
  {/if}
  <a class="btn btn-secundario ir-cuentas" href="#/ajustes?seccion=cuentas">Ir a Cuentas</a>
</section>

<style>
  h3 { font-size: var(--text-md); display: flex; align-items: center; gap: var(--space-xs); }
  :global(.ico-titulo) { width: 18px; height: 18px; color: var(--color-accent-strong); }
  .estado-nube { display: flex; gap: var(--space-sm); align-items: flex-start; }
  /* El ícono va del tamaño del texto y del color del estado, sin círculo detrás */
  .icono { display: flex; padding-top: var(--space-3xs); flex-shrink: 0; color: var(--color-muted); }
  .icono :global(svg) { width: 20px; height: 20px; }
  .estado-nube[data-estado="en-linea"] .icono { color: var(--color-success); }
  .estado-nube[data-estado="sin-conexion"] .icono { color: var(--color-warn); }
  .estado-nube[data-estado="error"] .icono { color: var(--color-error); }
  .textos { display: grid; gap: var(--space-3xs); min-width: 0; }
  .url { overflow-wrap: anywhere; }
  .ir-cuentas { justify-self: start; }
</style>
