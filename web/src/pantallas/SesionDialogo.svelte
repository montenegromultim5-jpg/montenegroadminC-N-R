<script lang="ts">
  import { untrack } from "svelte";
  import { almacen } from "../lib/datos/almacen.svelte";
  import { contrato, eliminarSesion, guardarSesion } from "../lib/datos/acciones";
  import { calendarDeSesion } from "../lib/dominio/enlaces";
  import { fechaLocalISO } from "../lib/dominio/fechas";
  import type { Sesion } from "../lib/dominio/tipos";
  import { abrirExterno } from "../lib/app/puente";
  import Dialogo from "../lib/ui/Dialogo.svelte";

  interface Props {
    abierto: boolean;
    alCerrar: () => void;
    sesion?: Sesion | null;
    contratoId?: string;
    fecha?: string;
  }
  let { abierto, alCerrar, sesion = null, contratoId = "", fecha = "" }: Props = $props();

  const TIPOS = ["Sesión de fotos", "Sesión de video", "Cita con el cliente", "Entrega de material", "Prueba de maquillaje", "Otro"];
  let f = $state<Sesion>(vacia());
  let intento = $state(false);

  function vacia(): Sesion {
    return { id: "", contratoId: "", tipo: "Sesión de fotos", fecha: fechaLocalISO(), horaInicio: "16:00", horaFin: "18:00", cliente: "", telefono: "", lugar: "", mapsUrl: "", notas: "" };
  }

  // Se rellena solo al abrir (los datos de fuera no deben borrar lo que se está escribiendo)
  $effect(() => {
    if (!abierto) return;
    untrack(() => {
      intento = false;
      const nueva = sesion ? { ...vacia(), ...JSON.parse(JSON.stringify(sesion)) } : vacia();
      if (!sesion) {
        if (fecha) nueva.fecha = fecha;
        const ev = contratoId ? contrato(contratoId) : undefined;
        if (ev) {
          nueva.contratoId = ev.id;
          nueva.cliente = ev.cliente;
          nueva.telefono = ev.telefono || "";
          nueva.lugar = ev.lugarSesion || "";
        }
      }
      f = nueva;
    });
  });

  const contratos = $derived(almacen.estado.eventos.filter((e) => e.estadoMaterial !== "entregado").slice().sort((a, b) => a.cliente.localeCompare(b.cliente)));

  function elegirContrato() {
    const ev = f.contratoId ? contrato(f.contratoId) : undefined;
    if (ev) {
      f.cliente = ev.cliente;
      f.telefono = ev.telefono || f.telefono;
    }
  }

  function guardar() {
    intento = true;
    if (!f.cliente.trim() || !f.fecha) {
      document.getElementById(!f.cliente.trim() ? "ses-cliente" : "ses-fecha")?.focus();
      return;
    }
    guardarSesion({ ...f, cliente: f.cliente.trim(), lugar: f.lugar?.trim() || "Por confirmar" });
    alCerrar();
  }

  function borrar() {
    if (sesion) eliminarSesion(sesion);
    alCerrar();
  }
</script>

<Dialogo {abierto} titulo={sesion ? "Sesión agendada" : "Agendar sesión"} {alCerrar}>
  {#if !contratoId}
    <div class="campo">
      <label for="ses-contrato">Contrato</label>
      <select id="ses-contrato" class="entrada" bind:value={f.contratoId} onchange={elegirContrato}>
        <option value="">Sin contrato (sesión independiente)</option>
        {#each contratos as ev (ev.id)}<option value={ev.id}>{ev.cliente}, evento del {ev.fecha}</option>{/each}
      </select>
    </div>
  {/if}
  <div class="rejilla-2">
    <div class="campo">
      <label for="ses-cliente">Cliente</label>
      <input id="ses-cliente" class="entrada" bind:value={f.cliente} autocomplete="name" aria-invalid={intento && !f.cliente.trim()} />
      <span class="error-campo">{intento && !f.cliente.trim() ? "Escribe el nombre del cliente." : ""}</span>
    </div>
    <div class="campo">
      <label for="ses-tipo">Tipo</label>
      <select id="ses-tipo" class="entrada" bind:value={f.tipo}>
        {#each TIPOS as t (t)}<option value={t}>{t}</option>{/each}
        {#if f.tipo && !TIPOS.includes(f.tipo)}<option value={f.tipo}>{f.tipo}</option>{/if}
      </select>
      <span class="ayuda"></span>
    </div>
    <div class="campo">
      <label for="ses-fecha">Fecha</label>
      <input id="ses-fecha" class="entrada" type="date" bind:value={f.fecha} aria-invalid={intento && !f.fecha} />
    </div>
    <div class="rejilla-2 horas">
      <div class="campo"><label for="ses-ini">Inicio</label><input id="ses-ini" class="entrada" type="time" bind:value={f.horaInicio} /></div>
      <div class="campo"><label for="ses-fin">Fin</label><input id="ses-fin" class="entrada" type="time" bind:value={f.horaFin} /></div>
    </div>
    <div class="campo">
      <label for="ses-lugar">Lugar</label>
      <input id="ses-lugar" class="entrada" bind:value={f.lugar} placeholder="Por confirmar" />
    </div>
    <div class="campo">
      <label for="ses-tel">Teléfono</label>
      <input id="ses-tel" class="entrada" type="tel" inputmode="tel" bind:value={f.telefono} />
    </div>
  </div>
  <div class="campo">
    <label for="ses-maps">Ubicación en Google Maps</label>
    <input id="ses-maps" class="entrada" type="url" inputmode="url" bind:value={f.mapsUrl} placeholder="Enlace o dirección (opcional)" />
  </div>
  <div class="campo">
    <label for="ses-notas">Notas</label>
    <textarea id="ses-notas" class="entrada" rows="2" bind:value={f.notas}></textarea>
  </div>

  {#snippet pie()}
    {#if sesion}
      <button type="button" class="btn btn-peligro" onclick={borrar}>Borrar</button>
      <button type="button" class="btn btn-texto" onclick={() => abrirExterno(calendarDeSesion(f))}>Google Calendar</button>
    {/if}
    <button type="button" class="btn btn-secundario" onclick={alCerrar}>Cancelar</button>
    <button type="button" class="btn btn-primario" onclick={guardar}>Guardar</button>
  {/snippet}
</Dialogo>

<style>
  .horas { gap: var(--space-sm); }
</style>
