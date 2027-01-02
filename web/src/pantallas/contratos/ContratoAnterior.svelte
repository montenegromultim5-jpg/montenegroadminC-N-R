<script lang="ts">
  import { untrack } from "svelte";
  // Registrar un contrato que se hizo en papel (o un evento rápido) para que aparezca en la agenda y en cobros.
  import { registrarContratoAnterior } from "../../lib/datos/acciones";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { fechaLocalISO } from "../../lib/dominio/fechas";
  import { ir } from "../../lib/ruta.svelte";
  import Dialogo from "../../lib/ui/Dialogo.svelte";
  import FechaOcupada from "../FechaOcupada.svelte";
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { colaboracion, type EstadoFecha } from "../../lib/datos/colaboracion.svelte";

  interface Props {
    abierto: boolean;
    alCerrar: () => void;
    fecha?: string;
  }
  let { abierto, alCerrar, fecha = "" }: Props = $props();

  let f = $state(vacio());
  let intento = $state(false);
  let inicial = "";
  /** Pregunta «¿cerrar sin guardar?» dentro de la misma ventana */
  let preguntar = $state(false);
  const sucio = () => JSON.stringify(f) !== inicial;
  function puedeCerrar(): boolean {
    if (!sucio() || preguntar) return true;
    preguntar = true;
    return false;
  }

  function vacio() {
    return { cliente: "", fecha: fechaLocalISO(), lugar: "", telefono: "", mapsUrl: "", paquete: "", detalles: "", total: "", inversion: "", anticipo: "" };
  }

  $effect(() => {
    if (!abierto) return;
    untrack(() => {
      f = { ...vacio(), ...(fecha ? { fecha } : {}) };
      inicial = JSON.stringify(f);
      intento = false;
      preguntar = false;
    });
  });

  const faltan = $derived({ cliente: !f.cliente.trim(), fecha: !f.fecha, lugar: !f.lugar.trim() });
  const resta = $derived(Math.max(0, num(f.total) - num(f.anticipo)));

  let bloqueo = $state<EstadoFecha | null>(null);
  let revisando = $state(false);

  async function guardar() {
    intento = true;
    if (faltan.cliente || faltan.fecha || faltan.lugar) {
      const primero = faltan.cliente ? "ant-cliente" : faltan.fecha ? "ant-fecha" : "ant-lugar";
      document.getElementById(primero)?.focus();
      return;
    }
    // Colaborador: el día que el administrador tiene evento hace falta su autorización
    if (almacen.cuenta?.rol === "colaborador") {
      revisando = true;
      const estado = await colaboracion.revisarFecha(f.fecha);
      revisando = false;
      if (estado !== "libre" && estado !== "aprobada") {
        bloqueo = estado;
        return;
      }
    }
    registrar();
  }

  function registrar() {
    const ev = registrarContratoAnterior({ ...f, total: num(f.total), inversion: num(f.inversion), anticipo: num(f.anticipo) });
    alCerrar();
    ir(`/contratos/${ev.id}`);
  }
</script>

<Dialogo {abierto} titulo="Registrar contrato anterior" {alCerrar} {puedeCerrar} ancho>
  {#if preguntar}
    <div class="preguntar" role="alert">
      <p><strong>¿Cerrar sin guardar?</strong> Lo que escribiste de este contrato se va a perder.</p>
      <div class="acciones">
        <button type="button" class="btn btn-primario btn-chico" onclick={() => (preguntar = false)}>Seguir aquí</button>
        <button type="button" class="btn btn-peligro btn-chico" onclick={alCerrar}>Cerrar sin guardar</button>
      </div>
    </div>
  {/if}
  <p class="tenue pequeno">Para contratos que ya hiciste en papel o eventos que solo quieres apartar: quedan en la agenda y en cobros, sin imprimir uno nuevo.</p>
  <div class="rejilla">
    <div class="campo">
      <label for="ant-cliente">Cliente</label>
      <input id="ant-cliente" class="entrada" autocomplete="name" bind:value={f.cliente} aria-invalid={intento && faltan.cliente} aria-describedby="ant-cliente-e" />
      <span id="ant-cliente-e" class="error-campo">{intento && faltan.cliente ? "Escribe el nombre del cliente." : ""}</span>
    </div>
    <div class="campo">
      <label for="ant-tel">Teléfono</label>
      <input id="ant-tel" class="entrada" type="tel" inputmode="tel" autocomplete="tel" bind:value={f.telefono} />
      <span class="ayuda"></span>
    </div>
    <div class="campo">
      <label for="ant-fecha">Fecha del evento</label>
      <input id="ant-fecha" class="entrada" type="date" bind:value={f.fecha} aria-invalid={intento && faltan.fecha} />
      <span class="error-campo">{intento && faltan.fecha ? "Elige la fecha del evento." : ""}</span>
    </div>
    <div class="campo">
      <label for="ant-lugar">Lugar</label>
      <input id="ant-lugar" class="entrada" bind:value={f.lugar} placeholder="Salón, municipio" aria-invalid={intento && faltan.lugar} />
      <span class="error-campo">{intento && faltan.lugar ? "Escribe dónde es el evento." : ""}</span>
    </div>
    <div class="campo">
      <label for="ant-paquete">Paquete o servicio</label>
      <input id="ant-paquete" class="entrada" bind:value={f.paquete} placeholder="Opcional" />
      <span class="ayuda"></span>
    </div>
    <div class="campo">
      <label for="ant-maps">Ubicación en Google Maps</label>
      <input id="ant-maps" class="entrada" type="url" inputmode="url" bind:value={f.mapsUrl} placeholder="Enlace o dirección (opcional)" />
      <span class="ayuda"></span>
    </div>
  </div>
  <div class="campo">
    <label for="ant-det">Lo que incluye o notas</label>
    <textarea id="ant-det" class="entrada" rows="3" bind:value={f.detalles}></textarea>
  </div>
  <div class="rejilla">
    <div class="campo">
      <label for="ant-total">Total del contrato ($)</label>
      <input id="ant-total" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={f.total} />
    </div>
    <div class="campo">
      <label for="ant-ant">Ya pagó ($)</label>
      <input id="ant-ant" placeholder="0" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={f.anticipo} />
    </div>
    <div class="campo">
      <label for="ant-inv">Inversión ($)</label>
      <input id="ant-inv" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={f.inversion} placeholder="Lo que te cuesta producirlo" />
    </div>
  </div>
  {#if num(f.total) > 0}<p class="pequeno">Queda por cobrar <strong class="num">{dinero(resta)}</strong>.</p>{/if}

  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={() => puedeCerrar() && alCerrar()}>Cancelar</button>
    <button type="button" class="btn btn-primario" onclick={guardar} disabled={revisando} aria-busy={revisando}>{revisando ? "Revisando fecha…" : "Guardar en la agenda"}</button>
  {/snippet}
</Dialogo>

<FechaOcupada abierto={bloqueo !== null} fecha={f.fecha} estado={bloqueo ?? "ocupado"} motivo={[f.cliente.trim(), f.paquete.trim()].filter(Boolean).join(" · ")} alContinuar={registrar} alCerrar={() => (bloqueo = null)} />

<style>
  .preguntar { display: grid; gap: var(--space-xs); padding: var(--space-sm) var(--space-md); margin-bottom: var(--space-sm); border-radius: var(--radius-control); background: var(--color-warn-weak); }
  .preguntar p { margin: 0; }
  .preguntar .acciones { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
</style>
