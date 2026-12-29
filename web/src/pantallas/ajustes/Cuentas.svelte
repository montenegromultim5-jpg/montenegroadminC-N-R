<script lang="ts">
  // Cuentas: tu acceso con correo y contraseña, las reglas que protegen la base y las cuentas de tus colaboradores.
  import { onMount } from "svelte";
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { acceso, cerrarSesionYSalir, pedirEntrada } from "../../lib/datos/acceso.svelte";
  import { colaboracion, type Solicitud } from "../../lib/datos/colaboracion.svelte";
  import { activarComoAdmin, baseProtegida, contrasenaSugerida, cuentaDeAdmin, problemaContrasena } from "../../lib/datos/cuenta";
  import { cambiarContrasena, leerConfigNube, recuperarContrasena, sesionGuardada } from "../../lib/datos/nube";
  import { paginaEstatus } from "../../lib/datos/portal.svelte";
  import { reglasFirebase } from "../../lib/datos/reglas";
  import { seguridad } from "../../lib/datos/seguridad.svelte";
  import { fechaLarga } from "../../lib/dominio/fechas";
  import { enlaceWhatsApp, primerNombre } from "../../lib/dominio/texto";
  import { abrirExterno } from "../../lib/app/puente";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import { IcoAgregarPersona, IcoCopiar, IcoMensaje, IcoPersonas, IcoSalir, IcoSeguro, IcoSincronizando } from "../../lib/ui/iconos";

  const cuenta = $derived(almacen.cuenta);
  const servidor = $derived(almacen.nube.url || leerConfigNube(almacen.textoNube())?.url || "");
  const paginaPanel = $derived(paginaEstatus(almacen.estado.config).replace(/estatus\/?(\?.*)?$/, ""));

  // ---------- Activar (sin cuenta todavía) ----------
  let apiTexto = $state(almacen.textoNube());
  const apiKey = $derived((apiTexto.match(/AIza[0-9A-Za-z_-]{20,}/) || [""])[0]);
  let nombre = $state(almacen.estado.config.representante || "");
  let correo = $state("");
  let contrasena = $state("");
  let trabajando = $state(false);
  let errorAlta = $state("");

  async function activar(crear: boolean) {
    errorAlta = "";
    if (!servidor) return (errorAlta = "Primero conecta la nube en Ajustes > Nube.");
    if (!apiKey) return (errorAlta = "Pega la configuración de tu app web de Firebase (trae la apiKey, empieza con AIza).");
    if (!nombre.trim() || !correo.trim()) return (errorAlta = "Escribe tu nombre y tu correo.");
    if (crear && problemaContrasena(contrasena, correo)) return (errorAlta = problemaContrasena(contrasena, correo));
    if (!crear && !contrasena) return (errorAlta = "Escribe tu contraseña.");
    trabajando = true;
    try {
      const s = await cuentaDeAdmin(correo, contrasena, apiKey, crear);
      await activarComoAdmin(s, servidor, nombre.trim(), almacen.estado.config.negocio || "");
      almacen.guardarYa();
      location.hash = "#/ajustes?seccion=cuentas";
      location.reload();
    } catch (e) {
      errorAlta = (e as Error).message;
      trabajando = false;
    }
  }

  // ---------- Mi cuenta ----------
  let nuevaContrasena = $state("");
  let cambiando = $state(false);
  let formaContrasena = $state(false);

  async function guardarContrasena() {
    const s = sesionGuardada();
    if (!s) return;
    const problema = problemaContrasena(nuevaContrasena, s.correo);
    if (problema) return avisos.error(problema);
    cambiando = true;
    try {
      await cambiarContrasena(s, nuevaContrasena);
      nuevaContrasena = "";
      formaContrasena = false;
      avisos.mostrar("Contraseña cambiada. Úsala la próxima vez que entres.");
    } catch (e) {
      avisos.error((e as Error).message);
    } finally {
      cambiando = false;
    }
  }

  // ---------- Reglas ----------
  let protegida = $state<boolean | null>(null);
  let revisando = $state(false);
  const reglas = $derived(cuenta?.rol === "admin" ? reglasFirebase(cuenta.uid) : "");

  async function revisar() {
    if (!cuenta) return;
    revisando = true;
    protegida = await baseProtegida(cuenta.servidor);
    seguridad.marcar(protegida);
    revisando = false;
  }

  async function copiar(texto: string, mensaje: string) {
    try {
      await navigator.clipboard.writeText(texto);
      avisos.mostrar(mensaje);
    } catch {
      avisos.error("No se pudo copiar. Selecciona el texto y cópialo a mano.");
    }
  }

  onMount(() => {
    if (cuenta?.rol === "admin") void revisar();
  });

  // ---------- Colaboradores ----------
  let alta = $state({ nombre: "", correo: "", telefono: "", contrasena: contrasenaSugerida() });
  let creando = $state(false);
  let errorColab = $state("");
  let recien = $state<{ nombre: string; correo: string; telefono: string; contrasena: string } | null>(null);
  const miembros = $derived(Object.entries(colaboracion.miembros).sort((a, b) => (a[1].nombre || "").localeCompare(b[1].nombre || "")));

  function mensajeAcceso(d: { nombre: string; correo: string; contrasena?: string }): string {
    const negocio = almacen.estado.config.negocio || "Montenegro Multimedia";
    return [
      `Hola ${primerNombre(d.nombre)}, ya tienes tu cuenta en el panel de ${negocio}.`,
      `Entra aquí: ${paginaPanel} (o instala la app que te mando).`,
      `Correo: ${d.correo}`,
      d.contrasena ? `Contraseña: ${d.contrasena}` : "Contraseña: la que te di (si no la recuerdas, toca «Olvidé mi contraseña»).",
      "Puedes cambiar tu contraseña en Ajustes > Cuentas.",
    ].join("\n");
  }

  async function crear(e: SubmitEvent) {
    e.preventDefault();
    errorColab = "";
    if (!alta.nombre.trim() || !alta.correo.trim()) return (errorColab = "Escribe el nombre y el correo de tu colaborador.");
    const problema = problemaContrasena(alta.contrasena, alta.correo);
    if (problema) return (errorColab = problema);
    creando = true;
    try {
      await colaboracion.crearColaborador(alta);
      recien = { ...alta };
      alta = { nombre: "", correo: "", telefono: "", contrasena: contrasenaSugerida() };
    } catch (err) {
      errorColab = (err as Error).message;
    } finally {
      creando = false;
    }
  }

  async function activarMiembro(uid: string, activo: boolean) {
    try {
      await colaboracion.activarMiembro(uid, activo);
      avisos.mostrar(activo ? "Cuenta activada." : "Cuenta desactivada: ya no podrá entrar ni ver el calendario.");
    } catch (e) {
      avisos.error((e as Error).message);
    }
  }

  async function restablecer(correoMiembro: string) {
    const s = sesionGuardada();
    if (!s) return;
    try {
      await recuperarContrasena(correoMiembro, s.apiKey);
      avisos.mostrar(`Le enviamos a ${correoMiembro} un correo para cambiar su contraseña.`);
    } catch (e) {
      avisos.error((e as Error).message);
    }
  }

  // ---------- Solicitudes del colaborador ----------
  const misSolicitudes = $derived(colaboracion.solicitudes.slice(0, 12));
  const textoEstado = { pendiente: "Esperando respuesta", aprobada: "Autorizada", rechazada: "No autorizada" } as const;
  const tonoEstado = { pendiente: "tono-ambar", aprobada: "tono-verde", rechazada: "tono-rosa" } as const;

  async function cancelar(s: Solicitud) {
    try {
      await colaboracion.cancelarSolicitud(s);
    } catch (e) {
      avisos.error((e as Error).message);
    }
  }
</script>

{#if !cuenta}
  <p class="tenue">Ponle correo y contraseña a tu panel y da cuentas a tus colaboradores. Cada colaborador tiene sus propios precios, paquetes y contratos; lo único que comparten contigo es el calendario.</p>

  {#if acceso.hayCuentas === true}
    <section class="tarjeta bloque">
      <p>Tu base ya tiene cuentas. Entra con tu correo y tu contraseña.</p>
      <button type="button" class="btn btn-primario" onclick={() => pedirEntrada()}>Entrar con mi cuenta</button>
    </section>
  {:else if !servidor}
    <section class="tarjeta bloque">
      <p>Primero conecta la nube: las cuentas viven en tu base de Firebase.</p>
      <a class="btn btn-primario" href="#/ajustes?seccion=nube">Ir a Nube</a>
    </section>
  {:else}
    <ol class="pasos-alta">
      <li class="tarjeta bloque">
        <h3><span class="numero">1</span>Activa el acceso con correo en Firebase</h3>
        <p class="pequeno">Abre la <strong>consola de Firebase</strong> de tu proyecto, entra a <strong>Authentication</strong>, toca <strong>Comenzar</strong> y en <strong>Método de acceso</strong> habilita <strong>Correo electrónico/contraseña</strong>.</p>
      </li>
      <li class="tarjeta bloque">
        <h3><span class="numero">2</span>Pega la configuración de tu app web</h3>
        <p class="pequeno">En <strong>Configuración del proyecto</strong> (el engrane), en <strong>Tus apps</strong>, copia el bloque <code>firebaseConfig</code> (si no hay una app web, crea una con el ícono &lt;/&gt;).</p>
        <div class="campo">
          <label for="cu-api">firebaseConfig o apiKey</label>
          <textarea id="cu-api" class="entrada" rows="3" bind:value={apiTexto} spellcheck="false" autocapitalize="off"></textarea>
          <span class={apiKey ? "ayuda ok" : "ayuda"}>{apiKey ? "Listo, ya está la apiKey." : "Debe traer una clave que empieza con AIza."}</span>
        </div>
      </li>
      <li class="tarjeta bloque">
        <h3><span class="numero">3</span>Crea tu cuenta de administrador</h3>
        <div class="rejilla-2">
          <div class="campo"><label for="cu-nombre">Tu nombre</label><input id="cu-nombre" class="entrada" bind:value={nombre} autocomplete="name" /></div>
          <div class="campo"><label for="cu-correo">Correo</label><input id="cu-correo" class="entrada" type="email" autocomplete="username" bind:value={correo} /></div>
          <div class="campo"><label for="cu-pass">Contraseña (8 o más, letras y números)</label><input id="cu-pass" class="entrada" type="password" autocomplete="new-password" bind:value={contrasena} /></div>
        </div>
        {#if errorAlta}<p class="error pequeno" role="alert">{errorAlta}</p>{/if}
        <div class="acciones">
          <button type="button" class="btn btn-primario" disabled={trabajando} aria-busy={trabajando} onclick={() => activar(true)}>{trabajando ? "Activando…" : "Crear mi cuenta y activar"}</button>
          <button type="button" class="btn btn-texto" disabled={trabajando} onclick={() => activar(false)}>Ya tengo cuenta en Firebase</button>
        </div>
      </li>
    </ol>
  {/if}
{:else}
  <section class="tarjeta bloque" aria-labelledby="t-mia">
    <h3 id="t-mia">Tu cuenta</h3>
    <dl class="datos">
      <div><dt>Nombre</dt><dd>{cuenta.nombre}</dd></div>
      <div><dt>Correo</dt><dd>{cuenta.correo}</dd></div>
      <div><dt>Tipo</dt><dd>{cuenta.rol === "admin" ? "Administrador" : `Colaborador de ${colaboracion.nombreAdmin()}`}</dd></div>
    </dl>
    {#if formaContrasena}
      <form class="fila-forma" onsubmit={(e) => { e.preventDefault(); guardarContrasena(); }}>
        <div class="campo"><label for="cu-nueva">Contraseña nueva (8 o más, letras y números)</label><input id="cu-nueva" class="entrada" type="password" autocomplete="new-password" bind:value={nuevaContrasena} /></div>
        <button type="submit" class="btn btn-primario" disabled={cambiando} aria-busy={cambiando}>Guardar</button>
        <button type="button" class="btn btn-secundario" onclick={() => (formaContrasena = false)}>Cancelar</button>
      </form>
    {:else}
      <div class="acciones">
        <button type="button" class="btn btn-secundario" onclick={() => (formaContrasena = true)}>Cambiar contraseña</button>
        <button type="button" class="btn btn-texto" onclick={cerrarSesionYSalir}><IcoSalir aria-hidden="true" />Cerrar sesión</button>
      </div>
    {/if}
  </section>

  {#snippet pasosReglas()}
    <ol class="pequeno instrucciones">
      <li>En la consola de Firebase abre <strong>Realtime Database</strong> y la pestaña <strong>Reglas</strong>.</li>
      <li>Borra todo lo que haya, pega estas reglas y toca <strong>Publicar</strong>.</li>
      <li>Vuelve aquí y toca <strong>Revisar</strong>.</li>
    </ol>
    <pre class="reglas">{reglas}</pre>
    <div class="acciones">
      <button type="button" class="btn btn-secundario btn-chico" onclick={() => copiar(reglas, "Reglas copiadas. Pégalas en Firebase.")}><IcoCopiar aria-hidden="true" />Copiar reglas</button>
    </div>
  {/snippet}
  {#if cuenta.rol === "admin"}
    <section class="tarjeta bloque" aria-labelledby="t-reglas">
      <div class="encabezado">
        <h3 id="t-reglas" class="con-icono"><span class="insignia chica {protegida ? 'tono-verde' : 'tono-rosa'}" aria-hidden="true"><IcoSeguro /></span>Protección de tu base</h3>
        <button type="button" class="btn btn-texto btn-chico" onclick={revisar} disabled={revisando}><IcoSincronizando aria-hidden="true" />Revisar</button>
      </div>
      {#if protegida === true}
        <p class="chip tono-verde">Protegida: sin contraseña nadie puede ver tus datos.</p>
        <details class="actualizar-reglas">
          <summary class="pequeno">Actualizar las reglas (si Firebase te sigue mandando avisos)</summary>
          {@render pasosReglas()}
        </details>
      {:else}
        <p class={protegida === false ? "chip tono-rosa" : "chip tono-gris"}>{protegida === false ? "Todavía abierta: cualquiera con la dirección puede leerla." : "No se pudo revisar (sin conexión)."}</p>
        {@render pasosReglas()}
        <p class="aviso pequeno">Al publicarlas, la versión anterior del panel deja de sincronizar: abre en cada dispositivo esta versión y entra con tu cuenta.</p>
      {/if}
    </section>

    <section class="tarjeta bloque" aria-labelledby="t-colab">
      <h3 id="t-colab" class="con-icono"><span class="insignia chica tono-violeta" aria-hidden="true"><IcoPersonas /></span>Colaboradores</h3>
      <p class="pequeno tenue">Cada colaborador entra con su correo y contraseña (en la página o en la app) y tiene sus propios precios, paquetes y contratos. Ve qué días tienes ocupados, sin datos de tus clientes, y para registrar un evento en un día tuyo te pide autorización.</p>

      {#if miembros.length}
        <ul class="miembros">
          {#each miembros as [uid, m] (uid)}
            <li class="miembro">
              <span class="quien"><strong>{m.nombre}</strong><span class="tenue pequeno">{m.correo}</span></span>
              <span class="chip {m.activo ? 'tono-verde' : 'tono-gris'}">{m.activo ? "Activo" : "Desactivado"}</span>
              <span class="acciones">
                {#if m.telefono}<button type="button" class="btn btn-texto btn-chico tono-verde" onclick={() => abrirExterno(enlaceWhatsApp(m.telefono, mensajeAcceso(m)))}><IcoMensaje aria-hidden="true" />Enviar acceso</button>{/if}
                <button type="button" class="btn btn-texto btn-chico" onclick={() => restablecer(m.correo)}>Cambiar su contraseña</button>
                <button type="button" class="btn btn-texto btn-chico" onclick={() => activarMiembro(uid, !m.activo)}>{m.activo ? "Desactivar" : "Activar"}</button>
              </span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="tenue pequeno">Todavía no tienes colaboradores.</p>
      {/if}

      {#if recien}
        <div class="recien pozo" role="status">
          <p><strong>Cuenta de {recien.nombre} lista.</strong> Mándale sus datos para entrar (la contraseña solo se muestra ahora):</p>
          <pre class="datos-acceso">{mensajeAcceso(recien)}</pre>
          <div class="acciones">
            {#if recien.telefono}<button type="button" class="btn btn-primario btn-chico tono-verde" onclick={() => recien && abrirExterno(enlaceWhatsApp(recien.telefono, mensajeAcceso(recien)))}><IcoMensaje aria-hidden="true" />Enviar por WhatsApp</button>{/if}
            <button type="button" class="btn btn-secundario btn-chico" onclick={() => recien && copiar(mensajeAcceso(recien), "Datos copiados.")}><IcoCopiar aria-hidden="true" />Copiar</button>
            <button type="button" class="btn btn-texto btn-chico" onclick={() => (recien = null)}>Listo</button>
          </div>
        </div>
      {/if}

      <form class="alta" onsubmit={crear} novalidate>
        <p class="etiqueta con-icono"><IcoAgregarPersona aria-hidden="true" />Agregar colaborador</p>
        <div class="rejilla-2">
          <div class="campo"><label for="co-nombre">Nombre</label><input id="co-nombre" class="entrada" bind:value={alta.nombre} autocomplete="off" /></div>
          <div class="campo"><label for="co-correo">Correo</label><input id="co-correo" class="entrada" type="email" bind:value={alta.correo} autocomplete="off" /></div>
          <div class="campo"><label for="co-tel">WhatsApp (opcional)</label><input id="co-tel" class="entrada" type="tel" inputmode="tel" bind:value={alta.telefono} autocomplete="off" /></div>
          <div class="campo"><label for="co-pass">Contraseña para él</label><input id="co-pass" class="entrada" bind:value={alta.contrasena} autocomplete="off" spellcheck="false" /></div>
        </div>
        {#if errorColab}<p class="error pequeno" role="alert">{errorColab}</p>{/if}
        <div class="acciones">
          <button type="submit" class="btn btn-primario" disabled={creando} aria-busy={creando}>{creando ? "Creando…" : "Crear cuenta"}</button>
        </div>
      </form>
    </section>
  {:else}
    <section class="tarjeta bloque" aria-labelledby="t-cal">
      <h3 id="t-cal">Calendario compartido</h3>
      <p class="pequeno tenue">En tu calendario ves los días que {colaboracion.nombreAdmin()} tiene ocupados. Si quieres registrar un evento en uno de esos días, la app te pide solicitar su autorización.</p>
      {#if misSolicitudes.length}
        <ul class="miembros">
          {#each misSolicitudes as s (s.id)}
            <li class="miembro">
              <span class="quien"><strong>{fechaLarga(s.fecha)}</strong><span class="tenue pequeno">{s.motivo || "Sin detalle"}{s.respuesta ? ` · ${s.respuesta}` : ""}</span></span>
              <span class="chip {tonoEstado[s.estado]}">{textoEstado[s.estado]}</span>
              {#if s.estado === "pendiente"}<span class="acciones"><button type="button" class="btn btn-texto btn-chico" onclick={() => cancelar(s)}>Cancelar</button></span>{/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="tenue pequeno">No has pedido autorizaciones.</p>
      {/if}
    </section>
  {/if}
{/if}

<style>
  h3 { font-size: var(--text-md); display: flex; align-items: center; gap: var(--space-xs); }
  .bloque { display: grid; gap: var(--space-sm); padding: var(--space-md) var(--space-lg); }
  .pasos-alta { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-md); }
  .numero { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--tono); color: var(--color-accent-ink); font-size: var(--text-sm); font-weight: 800; flex-shrink: 0; }
  .ok { color: var(--color-success); }
  .error { color: var(--color-error); }
  .datos { margin: 0; display: grid; gap: var(--space-2xs); }
  .datos div { display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: var(--space-sm); font-size: var(--text-sm); }
  .datos dt { color: var(--color-ink-2); font-weight: 600; }
  .datos dd { margin: 0; overflow-wrap: anywhere; }
  .fila-forma { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: end; }
  .fila-forma .campo { flex: 1 1 14rem; }
  .encabezado { display: flex; justify-content: space-between; align-items: center; gap: var(--space-sm); }
  .con-icono { display: flex; align-items: center; gap: var(--space-xs); }
  .con-icono :global(svg) { width: 18px; height: 18px; }
  .chip { justify-self: start; white-space: normal; }
  .instrucciones { margin: 0; padding-left: var(--space-lg); display: grid; gap: var(--space-2xs); }
  .actualizar-reglas { display: grid; gap: var(--space-sm); }
  .actualizar-reglas summary { cursor: pointer; color: var(--color-ink-2); font-weight: 600; }
  .actualizar-reglas[open] { gap: var(--space-sm); }
  .reglas, .datos-acceso { margin: 0; padding: var(--space-sm); background: var(--color-paper-2); border-radius: var(--radius-control); font-size: var(--text-xs); overflow-x: auto; max-height: 16rem; white-space: pre; }
  .datos-acceso { white-space: pre-wrap; overflow-wrap: anywhere; background: var(--color-card); }
  .aviso { color: var(--color-warn); }
  .miembros { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-xs); }
  .miembro { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs) var(--space-sm); padding: var(--space-sm); border-radius: var(--radius-control); background: var(--color-paper); }
  .quien { display: grid; min-width: 0; flex: 1 1 12rem; }
  .quien span { overflow-wrap: anywhere; }
  .recien { display: grid; gap: var(--space-sm); }
  .alta { display: grid; gap: var(--space-sm); padding-top: var(--space-sm); border-top: 1px solid var(--color-line); }
</style>
