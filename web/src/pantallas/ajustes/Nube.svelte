<script lang="ts">
  // Nube (Firebase): mismos datos en la computadora y el teléfono. Inicio de sesión opcional
  // para que solo tú puedas leer y escribir tus datos.
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { cerrarSesion, iniciarSesion, leerConfigNube, sesionGuardada } from "../../lib/datos/nube";
  import { plural } from "../../lib/dominio/texto";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import { IcoCopiar, IcoNube, IcoSalir, IcoSeguro, IcoSinNube, IcoSincronizando } from "../../lib/ui/iconos";

  const nube = $derived(almacen.nube);
  let texto = $state(almacen.textoNube());
  const cfg = $derived(leerConfigNube(texto));
  let conectando = $state(false);
  let errorTexto = $state("");

  let sesion = $state(sesionGuardada());
  let correo = $state(sesionGuardada()?.correo || "");
  let contrasena = $state("");
  let entrando = $state(false);
  let errorSesion = $state("");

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

  async function entrar() {
    errorSesion = "";
    if (!cfg?.apiKey) {
      errorSesion = "Para entrar con contraseña, pega arriba el bloque firebaseConfig completo (trae la apiKey) y toca Conectar.";
      return;
    }
    if (!correo.trim() || !contrasena) {
      errorSesion = "Escribe tu correo y tu contraseña.";
      return;
    }
    entrando = true;
    try {
      sesion = await iniciarSesion(correo.trim(), contrasena, cfg.apiKey);
      contrasena = "";
      await almacen.conectar(texto);
    } catch (e) {
      errorSesion = (e as Error).message;
    } finally {
      entrando = false;
    }
  }

  function salir() {
    cerrarSesion();
    sesion = null;
    void almacen.conectar(texto);
  }

  const REGLAS = `{
  "rules": {
    "montenegro_suite": {
      ".read": "auth != null",
      ".write": "auth != null"
    }
  }
}`;

  async function copiarReglas() {
    try {
      await navigator.clipboard.writeText(REGLAS);
      avisos.mostrar("Reglas copiadas. Pégalas en Firebase.");
    } catch {
      avisos.error("No se pudo copiar. Selecciona el texto y cópialo a mano.");
    }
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

<section class="seccion" aria-labelledby="t-seguridad">
  <h3 id="t-seguridad"><IcoSeguro aria-hidden="true" class="ico-titulo" />Proteger con contraseña</h3>
  {#if sesion}
    <p>Entraste como <strong>{sesion.correo}</strong>. Solo quien tenga tu contraseña puede ver tus datos (si ya pusiste las reglas de abajo).</p>
    <button type="button" class="btn btn-secundario salir" onclick={salir}><IcoSalir aria-hidden="true" />Cerrar sesión en este dispositivo</button>
  {:else}
    <p class="tenue pequeno">Recomendado. Sin contraseña, cualquiera que conozca la dirección de tu base podría leer tus datos.</p>
    <form class="entrar" onsubmit={(e) => { e.preventDefault(); entrar(); }} novalidate>
      <div class="campo"><label for="nb-correo">Correo</label><input id="nb-correo" class="entrada" type="email" autocomplete="username" bind:value={correo} /></div>
      <div class="campo"><label for="nb-pass">Contraseña</label><input id="nb-pass" class="entrada" type="password" autocomplete="current-password" bind:value={contrasena} /></div>
      <button type="submit" class="btn btn-secundario" disabled={entrando} aria-busy={entrando}>{entrando ? "Entrando…" : "Entrar"}</button>
    </form>
    {#if errorSesion}<p class="error pequeno" role="alert">{errorSesion}</p>{/if}
  {/if}

  <details class="pasos">
    <summary>Cómo activarlo en Firebase</summary>
    <ol>
      <li>En la consola de Firebase, abre <strong>Authentication</strong>, activa <strong>Correo electrónico/contraseña</strong> y crea tu usuario.</li>
      <li>En <strong>Configuración del proyecto</strong>, copia el bloque <code>firebaseConfig</code> de tu app web y pégalo arriba, en Conexión.</li>
      <li>Entra con tu correo y contraseña aquí, en cada computadora y teléfono.</li>
      <li>Al final, en <strong>Realtime Database</strong>, pestaña <strong>Reglas</strong>, pega esto y publica:</li>
    </ol>
    <pre class="reglas">{REGLAS}</pre>
    <button type="button" class="btn btn-secundario btn-chico" onclick={copiarReglas}><IcoCopiar aria-hidden="true" />Copiar reglas</button>
    <p class="aviso pequeno">Pon las reglas solo cuando todos tus dispositivos tengan esta versión nueva: la versión anterior no sabe entrar con contraseña y dejaría de sincronizar.</p>
  </details>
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
  .entrar { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: var(--space-sm); align-items: end; }
  .salir { justify-self: start; }
  .error { color: var(--color-error); }
  .pasos { display: grid; gap: var(--space-sm); padding: var(--space-sm) var(--space-md); border: 1px solid var(--color-rule); border-radius: var(--radius-card); }
  .pasos summary { cursor: pointer; font-weight: 600; min-height: var(--hit); display: flex; align-items: center; }
  .pasos ol { margin: 0; padding-left: var(--space-lg); display: grid; gap: var(--space-xs); font-size: var(--text-sm); }
  .reglas { margin: var(--space-xs) 0; padding: var(--space-sm); background: var(--color-paper-2); border-radius: var(--radius-control); font-size: var(--text-xs); overflow-x: auto; }
  .aviso { margin-top: var(--space-xs); color: var(--color-warn); }
  @media (max-width: 40rem) {
    .entrar { grid-template-columns: minmax(0, 1fr); align-items: stretch; }
    .entrar .btn { justify-self: start; }
  }
</style>
