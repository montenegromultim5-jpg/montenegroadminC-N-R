<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { fechaLocalISO } from "../../lib/dominio/fechas";
  import { plural } from "../../lib/dominio/texto";
  import { guardarArchivo } from "../../lib/app/puente";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import Dialogo from "../../lib/ui/Dialogo.svelte";
  import { IcoDescargar, IcoSubir } from "../../lib/ui/iconos";

  let archivo: HTMLInputElement | undefined = $state();
  let leido = $state<{ nombre: string; datos: Record<string, unknown> } | null>(null);
  let errorArchivo = $state("");
  let descargando = $state(false);

  const resumen = (d: Record<string, unknown>) => {
    const n = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]).length : d[k] && typeof d[k] === "object" ? Object.keys(d[k] as object).length : 0);
    return [
      plural(n("eventos"), "contrato", "contratos"),
      plural(n("notasGuardadas"), "nota", "notas"),
      plural(n("rentas"), "renta", "rentas"),
      plural(n("sesiones"), "sesión", "sesiones"),
      plural(n("deudores"), "persona en Cobros", "personas en Cobros"),
    ].join(", ");
  };

  const tamano = $derived.by(() => {
    void almacen.version;
    const bytes = new Blob([JSON.stringify(almacen.instantanea())]).size;
    return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  });

  async function descargar() {
    descargando = true;
    try {
      const json = JSON.stringify(almacen.instantanea(), null, 2);
      await guardarArchivo(`respaldo_montenegro_multimedia_${fechaLocalISO()}.json`, new Blob([json], { type: "application/json" }));
    } catch (e) {
      avisos.error("No se pudo guardar el respaldo: " + (e as Error).message);
    } finally {
      descargando = false;
    }
  }

  async function alElegir(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    errorArchivo = "";
    if (!f) return;
    try {
      const datos = JSON.parse(await f.text());
      if (!datos || typeof datos !== "object" || Array.isArray(datos)) throw new Error();
      if (!("eventos" in datos) && !("config" in datos) && !("notasGuardadas" in datos)) throw new Error();
      leido = { nombre: f.name, datos };
    } catch {
      errorArchivo = "Ese archivo no es un respaldo del panel. Elige el .json que descargaste aquí.";
    }
  }

  function aplicar() {
    if (!leido) return;
    const d = leido.datos;
    const actual = almacen.instantanea();
    const nube = actual.config.firebaseRawInput;
    // Igual que la versión anterior: lo del respaldo reemplaza, lo que no trae se conserva
    almacen.reemplazar({ ...actual, ...d, config: d.config && typeof d.config === "object" ? { ...(d.config as object), firebaseRawInput: nube } : actual.config });
    leido = null;
    avisos.mostrar("Respaldo cargado.");
  }
</script>

<p class="tenue">Un respaldo es un archivo con todos tus datos: contratos, notas, rentas, cobros, paquetes y ajustes. Descarga uno cada semana y guárdalo en tu correo o en Drive.</p>

<section class="seccion" aria-labelledby="t-descargar">
  <h3 id="t-descargar">Descargar</h3>
  <p class="pequeno">Ahora tienes {resumen(almacen.instantanea() as unknown as Record<string, unknown>)}. Ocupan {tamano}.</p>
  <button type="button" class="btn btn-primario" onclick={descargar} disabled={descargando} aria-busy={descargando}><IcoDescargar aria-hidden="true" />{descargando ? "Preparando…" : "Descargar respaldo"}</button>
</section>

<section class="seccion" aria-labelledby="t-cargar">
  <h3 id="t-cargar">Cargar un respaldo</h3>
  <p class="pequeno tenue">Reemplaza los datos de este dispositivo, y de la nube si está conectada, con los del archivo.</p>
  <button type="button" class="btn btn-secundario" onclick={() => archivo?.click()}><IcoSubir aria-hidden="true" />Elegir archivo .json</button>
  <input type="file" accept=".json,application/json" hidden bind:this={archivo} onchange={alElegir} />
  {#if errorArchivo}<p class="error pequeno" role="alert">{errorArchivo}</p>{/if}
</section>

<Dialogo abierto={leido !== null} titulo="¿Cargar este respaldo?" alCerrar={() => (leido = null)}>
  {#if leido}
    <p><strong>{leido.nombre}</strong> trae {resumen(leido.datos)}.</p>
    <p>Lo que tienes ahora se reemplaza. Si tienes dudas, descarga antes un respaldo de lo actual.</p>
  {/if}
  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={() => (leido = null)}>Cancelar</button>
    <button type="button" class="btn btn-peligro" onclick={aplicar}>Reemplazar mis datos</button>
  {/snippet}
</Dialogo>

<style>
  h3 { font-size: var(--text-md); }
  .seccion > .btn { justify-self: start; }
  .error { color: var(--color-error); }
</style>
