<script lang="ts">
  // Pantalla de entrada: correo y contraseña. Sirve igual para el administrador y para los colaboradores;
  // la app averigua sola quién es y abre sus datos.
  import { onMount } from "svelte";
  import logo from "../assets/logo-montenegro.png";
  import { almacen } from "../lib/datos/almacen.svelte";
  import { acceso, continuarSinCuenta } from "../lib/datos/acceso.svelte";
  import { datosPublicos, dispositivoConCuentas, entrar, servidorDe } from "../lib/datos/cuenta";
  import { recuperarContrasena } from "../lib/datos/nube";
  import { colorBarras } from "../lib/app/puente";
  import { IcoCandado, IcoOcultar, IcoVer } from "../lib/ui/iconos";

  let correo = $state("");
  let contrasena = $state("");
  let ver = $state(false);
  let servidor = $state(servidorDe(almacen.textoNube()));
  let entrando = $state(false);
  let error = $state("");
  let mensaje = $state("");

  const negocio = $derived(acceso.publico?.negocio || "Montenegro Multimedia");
  const sinCuenta = $derived(acceso.hayCuentas !== true && !dispositivoConCuentas());

  onMount(() => {
    colorBarras("#f4f7fb");
    document.getElementById("en-correo")?.focus();
  });

  async function enviar(e: SubmitEvent) {
    e.preventDefault();
    error = "";
    mensaje = "";
    if (!correo.trim() || !contrasena) {
      error = "Escribe tu correo y tu contraseña.";
      return;
    }
    entrando = true;
    try {
      await entrar(correo, contrasena, servidorDe(servidor));
      almacen.guardarYa();
      location.reload();
    } catch (err) {
      error = (err as Error).message;
      entrando = false;
    }
  }

  async function olvide() {
    error = "";
    mensaje = "";
    if (!correo.trim()) {
      error = "Escribe tu correo arriba y vuelve a tocar «Olvidé mi contraseña».";
      document.getElementById("en-correo")?.focus();
      return;
    }
    try {
      const pub = acceso.publico || (await datosPublicos(servidorDe(servidor)));
      if (!pub) throw new Error("Esta base todavía no tiene cuentas.");
      await recuperarContrasena(correo.trim(), pub.apiKey);
      mensaje = `Te enviamos un correo a ${correo.trim()} para cambiar tu contraseña. Revisa también la carpeta de spam.`;
    } catch (err) {
      error = (err as Error).message;
    }
  }
</script>

<main class="entrar">
  <div class="tarjeta caja aparece">
    <img class="logo" src={logo} alt="Montenegro Fotografía y Video" width="168" height="56" />
    <div class="cabeza">
      <span class="insignia grande llena tono-turquesa" aria-hidden="true"><IcoCandado /></span>
      <div>
        <h1>Entra a tu panel</h1>
        <p class="tenue pequeno">{negocio}</p>
      </div>
    </div>

    {#if acceso.motivo}<p class="motivo pequeno" role="status">{acceso.motivo}</p>{/if}

    <form onsubmit={enviar} novalidate>
      <div class="campo">
        <label for="en-correo">Correo</label>
        <input id="en-correo" class="entrada" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" bind:value={correo} />
      </div>
      <div class="campo">
        <label for="en-pass">Contraseña</label>
        <div class="con-ojo">
          <input id="en-pass" class="entrada" type={ver ? "text" : "password"} autocomplete="current-password" bind:value={contrasena} />
          <button type="button" class="btn btn-icono btn-texto ojo" aria-label={ver ? "Ocultar contraseña" : "Ver contraseña"} aria-pressed={ver} onclick={() => (ver = !ver)}>
            {#if ver}<IcoOcultar />{:else}<IcoVer />{/if}
          </button>
        </div>
      </div>
      {#if error}<p class="error pequeno" role="alert">{error}</p>{/if}
      {#if mensaje}<p class="ok pequeno" role="status">{mensaje}</p>{/if}
      <button type="submit" class="btn btn-primario entrar-btn" disabled={entrando} aria-busy={entrando}>{entrando ? "Entrando…" : "Entrar"}</button>
      <button type="button" class="btn btn-texto btn-chico olvide" onclick={olvide}>Olvidé mi contraseña</button>
    </form>

    <details class="otra">
      <summary>Otra base de datos</summary>
      <div class="campo">
        <label for="en-servidor">Dirección de la base (Firebase)</label>
        <input id="en-servidor" class="entrada" type="url" autocapitalize="off" spellcheck="false" bind:value={servidor} />
        <span class="ayuda">Solo si tu administrador te dio otra. Termina en firebaseio.com.</span>
      </div>
    </details>

    {#if sinCuenta}
      <div class="sin-cuenta">
        <button type="button" class="btn btn-secundario" onclick={continuarSinCuenta}>Continuar sin cuenta</button>
        <span class="tenue pequeno">{acceso.hayCuentas === false ? "Tu base todavía no pide contraseña." : "Sin internet no se puede revisar tu cuenta."}</span>
      </div>
    {/if}
  </div>
</main>

<style>
  .entrar { min-height: 100dvh; display: grid; place-items: center; padding: var(--space-lg) var(--space-md); background: radial-gradient(circle at 20% 0%, var(--turquesa-suave) 0, transparent 45%), var(--color-paper); }
  .caja { width: min(100%, 26rem); display: grid; gap: var(--space-md); padding: var(--space-xl) var(--space-lg); }
  .logo { width: 150px; height: auto; justify-self: center; }
  .cabeza { display: flex; gap: var(--space-sm); align-items: center; }
  h1 { font-size: var(--text-xl); }
  form { display: grid; gap: var(--space-sm); }
  .con-ojo { position: relative; }
  .con-ojo .entrada { width: 100%; padding-right: calc(var(--control-h) + var(--space-2xs)); }
  .ojo { position: absolute; right: 0; top: 50%; transform: translateY(-50%); }
  .entrar-btn { width: 100%; margin-top: var(--space-2xs); }
  .olvide { justify-self: center; }
  .motivo { padding: var(--space-sm) var(--space-md); border-radius: var(--radius-control); background: var(--color-warn-weak); color: var(--color-warn); }
  .error { color: var(--color-error); }
  .ok { color: var(--color-success); }
  .otra { font-size: var(--text-sm); }
  .otra summary { cursor: pointer; color: var(--color-ink-2); min-height: var(--hit); display: flex; align-items: center; }
  .otra .campo { margin-top: var(--space-xs); }
  .sin-cuenta { display: grid; gap: var(--space-2xs); justify-items: center; text-align: center; padding-top: var(--space-sm); border-top: 1px solid var(--color-line); }
</style>
