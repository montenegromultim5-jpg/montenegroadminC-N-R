<script lang="ts">
  import { untrack } from "svelte";
  // Anotar quién te debe, por qué, el total y lo que dejó a cuenta (antes: "Por cobrar").
  import { almacen, tocar } from "../lib/datos/almacen.svelte";
  import { buscarDeudorPorNombre, fraseDeuda, nuevaDeuda, pagadoDeuda } from "../lib/dominio/cobros";
  import { num } from "../lib/dominio/dinero";
  import { fechaLocalISO } from "../lib/dominio/fechas";
  import type { Deuda, Deudor } from "../lib/dominio/tipos";
  import Dialogo from "../lib/ui/Dialogo.svelte";

  interface Props {
    abierto: boolean;
    alCerrar: () => void;
    /** Para editar una deuda existente */
    persona?: Deudor | null;
    deuda?: Deuda | null;
    /** Datos sugeridos (por ejemplo, desde una renta) */
    sugerido?: { nombre?: string; telefono?: string; concepto?: string; fecha?: string; monto?: number } | null;
  }
  let { abierto, alCerrar, persona = null, deuda = null, sugerido = null }: Props = $props();

  const ATAJOS = ["Renta de equipo", "Edición de video", "Sesión de fotos", "Impresiones", "Cobertura de evento", "Marcos y ampliaciones"];
  let f = $state({ nombre: "", telefono: "", concepto: "", fecha: fechaLocalISO(), monto: "", anticipo: "", nota: "" });
  let intento = $state(false);

  // Se rellena solo al abrir
  $effect(() => {
    if (!abierto) return;
    untrack(() => {
      intento = false;
      f = {
        nombre: persona?.nombre || sugerido?.nombre || "",
        telefono: persona?.telefono || sugerido?.telefono || "",
        concepto: deuda?.concepto || sugerido?.concepto || "",
        fecha: deuda?.fecha || sugerido?.fecha || fechaLocalISO(),
        monto: deuda ? String(deuda.monto) : sugerido?.monto ? String(sugerido.monto) : "",
        anticipo: "",
        nota: deuda?.nota || "",
      };
    });
  });

  const nombres = $derived(almacen.estado.deudores.map((p) => p.nombre));
  const pagadoActual = $derived(deuda ? pagadoDeuda(deuda) : num(f.anticipo));
  const vistaPrevia = $derived(num(f.monto) > 0 ? fraseDeuda(f.concepto || "sin concepto", f.fecha, num(f.monto), pagadoActual) : "");

  function alEscribirNombre() {
    const p = buscarDeudorPorNombre(almacen.estado.deudores, f.nombre);
    if (p?.telefono && !f.telefono) f.telefono = p.telefono;
  }

  function guardar() {
    intento = true;
    if (!f.nombre.trim() || !f.concepto.trim() || num(f.monto) <= 0) {
      document.getElementById(!f.nombre.trim() ? "deu-nombre" : !f.concepto.trim() ? "deu-concepto" : "deu-monto")?.focus();
      return;
    }
    if (deuda && persona) {
      persona.nombre = f.nombre.trim();
      persona.telefono = f.telefono.trim();
      Object.assign(deuda, { concepto: f.concepto.trim(), fecha: f.fecha, monto: num(f.monto), nota: f.nota.trim() });
      tocar(persona);
    } else {
      if (num(f.anticipo) > num(f.monto)) {
        document.getElementById("deu-ant")?.focus();
        return;
      }
      nuevaDeuda(almacen.estado.deudores, { nombre: f.nombre, telefono: f.telefono, concepto: f.concepto, fecha: f.fecha, monto: num(f.monto), anticipo: num(f.anticipo), nota: f.nota }, persona?.id);
    }
    almacen.guardar();
    alCerrar();
  }
</script>

<Dialogo {abierto} titulo={deuda ? "Editar deuda" : "Anotar deuda"} {alCerrar}>
  <div class="rejilla-2">
    <div class="campo">
      <label for="deu-nombre">¿Quién te debe?</label>
      <input id="deu-nombre" class="entrada" list="deu-nombres" autocomplete="off" bind:value={f.nombre} oninput={alEscribirNombre} aria-invalid={intento && !f.nombre.trim()} />
      <datalist id="deu-nombres">{#each nombres as n (n)}<option value={n}></option>{/each}</datalist>
      <span class="error-campo">{intento && !f.nombre.trim() ? "Escribe el nombre." : ""}</span>
    </div>
    <div class="campo">
      <label for="deu-tel">Teléfono (para WhatsApp)</label>
      <input id="deu-tel" class="entrada" type="tel" inputmode="tel" bind:value={f.telefono} />
      <span class="ayuda"></span>
    </div>
  </div>
  <div class="campo">
    <label for="deu-concepto">¿Por qué te debe?</label>
    <input id="deu-concepto" class="entrada" bind:value={f.concepto} aria-invalid={intento && !f.concepto.trim()} />
    <div class="atajos" role="group" aria-label="Conceptos frecuentes">
      {#each ATAJOS as a (a)}<button type="button" class="btn btn-secundario btn-chico" onclick={() => (f.concepto = a)}>{a}</button>{/each}
    </div>
  </div>
  <div class="rejilla">
    <div class="campo"><label for="deu-fecha">Fecha</label><input id="deu-fecha" class="entrada" type="date" bind:value={f.fecha} /></div>
    <div class="campo">
      <label for="deu-monto">Total ($)</label>
      <input id="deu-monto" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={f.monto} aria-invalid={intento && num(f.monto) <= 0} />
    </div>
    {#if !deuda}
      <div class="campo">
        <label for="deu-ant">Dejó a cuenta ($)</label>
        <input id="deu-ant" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={f.anticipo} aria-invalid={num(f.anticipo) > num(f.monto) && num(f.monto) > 0} />
        <span class="error-campo">{num(f.anticipo) > num(f.monto) && num(f.monto) > 0 ? "No puede ser mayor que el total." : ""}</span>
      </div>
    {/if}
  </div>
  <div class="campo"><label for="deu-nota">Nota</label><input id="deu-nota" class="entrada" bind:value={f.nota} placeholder="Dejó INE, paga el viernes…" /></div>
  {#if vistaPrevia}<p class="previa">{f.nombre ? `${f.nombre}: ` : ""}{vistaPrevia}</p>{/if}
  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={alCerrar}>Cancelar</button>
    <button type="button" class="btn btn-primario" onclick={guardar}>Guardar</button>
  {/snippet}
</Dialogo>

<style>
  .atajos { display: flex; flex-wrap: wrap; gap: var(--space-2xs); margin-top: var(--space-2xs); }
  .previa { padding: var(--space-sm) var(--space-md); border-radius: var(--radius-control); background: var(--color-accent-weak); font-size: var(--text-sm); }
</style>
