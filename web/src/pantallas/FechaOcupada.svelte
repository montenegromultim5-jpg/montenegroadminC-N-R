<script lang="ts">
  // Colaborador: el administrador ya tiene un evento ese día. Para registrar el suyo, le pide autorización.
  import { untrack } from "svelte";
  import { colaboracion, type EstadoFecha } from "../lib/datos/colaboracion.svelte";
  import { fechaLarga } from "../lib/dominio/fechas";
  import { avisos } from "../lib/ui/avisos.svelte";
  import Dialogo from "../lib/ui/Dialogo.svelte";

  interface Props {
    abierto: boolean;
    fecha: string;
    estado: EstadoFecha;
    /** Para qué es (cliente, tipo de evento) */
    motivo?: string;
    /** Si viene de guardar un contrato: después de pedir, se guarda en espera */
    alContinuar?: () => void;
    alCerrar: () => void;
  }
  let { abierto, fecha, estado, motivo = "", alContinuar, alCerrar }: Props = $props();

  let texto = $state("");
  let enviando = $state(false);
  let error = $state("");

  $effect(() => {
    if (!abierto) return;
    const m = motivo;
    untrack(() => {
      texto = m;
      error = "";
    });
  });

  const admin = $derived(colaboracion.nombreAdmin());
  const dia = $derived(fechaLarga(fecha));
  const rechazo = $derived(colaboracion.solicitudes.find((s) => s.fecha === fecha && s.estado === "rechazada")?.respuesta || "");
  const titulo = $derived(estado === "pendiente" ? "Esperando autorización" : estado === "rechazada" ? "Fecha no autorizada" : "Ese día ya está ocupado");

  async function pedir() {
    enviando = true;
    error = "";
    try {
      await colaboracion.pedirAutorizacion(fecha, texto);
      avisos.mostrar(`Solicitud enviada a ${admin}. Te avisamos cuando responda.`);
      alCerrar();
      alContinuar?.();
    } catch (e) {
      error = (e as Error).message;
    } finally {
      enviando = false;
    }
  }

  function seguir() {
    alCerrar();
    alContinuar?.();
  }
</script>

<Dialogo {abierto} {titulo} {alCerrar}>
  {#if estado === "pendiente"}
    <p>Ya le pediste a <strong>{admin}</strong> autorización para el <strong>{dia}</strong> y todavía no responde.</p>
    {#if alContinuar}<p class="tenue pequeno">Puedes guardar el contrato: queda marcado «Espera autorización» y no se puede imprimir hasta que {admin} lo apruebe.</p>{/if}
  {:else}
    {#if estado === "rechazada"}
      <p><strong>{admin}</strong> no autorizó el <strong>{dia}</strong>{rechazo ? `: «${rechazo}»` : "."}</p>
      <p class="tenue pequeno">Puedes elegir otra fecha o volver a pedirle autorización.</p>
    {:else}
      <p><strong>{admin}</strong> ya tiene un evento el <strong>{dia}</strong>. Para registrar uno tuyo ese día necesitas su autorización.</p>
    {/if}
    <div class="campo">
      <label for="fo-motivo">¿Para qué es? (lo verá {admin})</label>
      <input id="fo-motivo" class="entrada" bind:value={texto} placeholder="Boda de Ana, 6 horas" maxlength="200" />
    </div>
    {#if alContinuar}<p class="tenue pequeno">El contrato se guarda marcado «Espera autorización» y se podrá imprimir cuando {admin} lo apruebe.</p>{/if}
  {/if}
  {#if error}<p class="error pequeno" role="alert">{error}</p>{/if}

  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={alCerrar}>Cambiar la fecha</button>
    {#if estado === "pendiente"}
      {#if alContinuar}<button type="button" class="btn btn-primario" onclick={seguir}>Guardar en espera</button>{/if}
    {:else}
      <button type="button" class="btn btn-primario" disabled={enviando} aria-busy={enviando} onclick={pedir}>{enviando ? "Enviando…" : alContinuar ? "Pedir autorización y guardar" : "Pedir autorización"}</button>
    {/if}
  {/snippet}
</Dialogo>

<style>
  .error { color: var(--color-error); }
</style>
