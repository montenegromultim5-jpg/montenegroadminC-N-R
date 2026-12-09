<script lang="ts">
  import { almacen, tocar } from "../../lib/datos/almacen.svelte";
  import { inversionDePaquete } from "../../lib/dominio/contratos";
  import { dinero, num } from "../../lib/dominio/dinero";
  import { fechaLocalISO } from "../../lib/dominio/fechas";
  import { extraerPuntosDeTexto, extraerPuntosSoloConEtiqueta, textoDesdePuntos, type Punto } from "../../lib/dominio/puntos";
  import { nuevoId, plural } from "../../lib/dominio/texto";
  import type { Paquete } from "../../lib/dominio/tipos";
  import { guardarArchivo } from "../../lib/app/puente";
  import { avisos } from "../../lib/ui/avisos.svelte";
  import Dialogo from "../../lib/ui/Dialogo.svelte";
  import EditorPuntos from "../../lib/ui/EditorPuntos.svelte";
  import { IcoAgregar, IcoBorrar, IcoDescargar, IcoEditar } from "../../lib/ui/iconos";

  const guardar = () => almacen.guardar();
  const config = $derived(almacen.estado.config);

  // ---------- Editor de un paquete ----------
  let abierto = $state(false);
  let b = $state<Paquete>({ id: "", nombre: "", horas: 6, precio: 0, inversion: 0, descripcion: "" });
  let puntos = $state<Punto[]>([]);
  let intento = $state(false);
  let mensaje = $state("");

  function abrir(p?: Paquete) {
    b = p
      ? { ...JSON.parse(JSON.stringify(p)), inversion: inversionDePaquete(p, config) }
      : { id: "", nombre: "", horas: 6, precio: 0, inversion: num(config.inversionBasePaquete), descripcion: "" };
    puntos = extraerPuntosDeTexto(b.descripcion || "");
    intento = false;
    mensaje = "";
    abierto = true;
  }

  function cargarTxt(texto: string, nombreArchivo: string) {
    const { puntos: leidos, omitidos } = extraerPuntosSoloConEtiqueta(texto);
    puntos = leidos;
    const campo = (re: RegExp) => texto.match(re)?.[1]?.trim();
    if (!b.nombre.trim()) b.nombre = campo(/PAQUETE\s*:\s*(.+)/i) || nombreArchivo.replace(/\.txt$/i, "");
    const horas = campo(/HORAS\s*:\s*([0-9.]+)/i);
    if (horas) b.horas = num(horas);
    const precio = campo(/PRECIO\s*:\s*\$?\s*([0-9.,]+)/i);
    if (precio) b.precio = num(precio.replace(/,/g, ""));
    const inversion = campo(/INVERSI[OÓ]N\s*:\s*\$?\s*([0-9.,]+)/i);
    if (inversion) b.inversion = num(inversion.replace(/,/g, ""));
    mensaje =
      `Se cargaron ${plural(leidos.length, "punto", "puntos")} con [FOTO] o [VIDEO]` +
      (omitidos.length ? `; ${plural(omitidos.length, "renglón sin etiqueta no se tomó", "renglones sin etiqueta no se tomaron")}.` : ".");
  }

  function guardarPaquete() {
    intento = true;
    if (!b.nombre.trim()) {
      document.getElementById("pq-nombre")?.focus();
      return;
    }
    const lista = almacen.estado.paquetes;
    const p: Paquete = {
      ...($state.snapshot(b) as Paquete),
      nombre: b.nombre.trim(),
      horas: num(b.horas) || 6,
      precio: Math.max(0, num(b.precio)),
      inversion: Math.max(0, num(b.inversion)),
      descripcion: textoDesdePuntos(puntos.filter((x) => x.texto.trim())),
    };
    if (p.id) {
      const i = lista.findIndex((x) => x.id === p.id);
      const anterior = i >= 0 ? inversionDePaquete(lista[i], config) : null;
      if (i >= 0) lista[i] = tocar(p);
      else lista.push(tocar(p));
      // Los contratos próximos de este paquete que tenían la inversión anterior toman la nueva
      if (anterior !== null && anterior !== p.inversion) {
        const hoy = fechaLocalISO();
        let n = 0;
        for (const ev of almacen.estado.eventos) {
          if (ev.paqueteId === p.id && ev.fecha >= hoy && num(ev.inversionPaquete) === anterior) {
            ev.inversionPaquete = p.inversion;
            tocar(ev);
            n++;
          }
        }
        if (n) avisos.mostrar(`La nueva inversión también se aplicó a ${plural(n, "contrato próximo", "contratos próximos")} de este paquete.`);
      }
    } else {
      p.id = nuevoId("pkg");
      const iPersonalizado = lista.findIndex((x) => x.id === "pkg_custom");
      if (iPersonalizado >= 0) lista.splice(iPersonalizado, 0, tocar(p));
      else lista.push(tocar(p));
    }
    guardar();
    abierto = false;
  }

  function borrar(p: Paquete) {
    const lista = almacen.estado.paquetes;
    const i = lista.indexOf(p);
    if (i < 0) return;
    const [q] = lista.splice(i, 1);
    guardar();
    avisos.conDeshacer(`Paquete ${q.nombre} borrado.`, () => {
      lista.splice(Math.min(i, lista.length), 0, q);
      guardar();
    });
  }

  // ---------- Inversión base ----------
  let confirmar = $state(false);

  function aplicarATodo() {
    const base = Math.max(0, num(config.inversionBasePaquete));
    const antesPaq = new Map(almacen.estado.paquetes.map((p) => [p.id, p.inversion]));
    const antesEv = new Map(almacen.estado.eventos.map((e) => [e.id, { inversionPaquete: e.inversionPaquete, inversionManualCero: e.inversionManualCero }]));
    for (const p of almacen.estado.paquetes) {
      p.inversion = base;
      tocar(p);
    }
    let n = 0;
    for (const ev of almacen.estado.eventos) {
      if (num(ev.total) > 0) {
        ev.inversionPaquete = base;
        ev.inversionManualCero = false;
        tocar(ev);
        n++;
      }
    }
    guardar();
    confirmar = false;
    avisos.conDeshacer(`Inversión de ${dinero(base)} aplicada a ${plural(antesPaq.size, "paquete", "paquetes")} y ${plural(n, "contrato", "contratos")}.`, () => {
      for (const p of almacen.estado.paquetes) {
        if (!antesPaq.has(p.id)) continue;
        p.inversion = antesPaq.get(p.id);
        tocar(p);
      }
      for (const ev of almacen.estado.eventos) {
        const a = antesEv.get(ev.id);
        if (!a) continue;
        Object.assign(ev, a);
        tocar(ev);
      }
      guardar();
    });
  }

  async function descargarTxt() {
    const texto = almacen.estado.paquetes
      .map((p) => {
        const inv = inversionDePaquete(p, config);
        const libre = Math.max(0, num(p.precio) - inv);
        return `PAQUETE: ${p.nombre}\nHORAS: ${p.horas}\nPRECIO: $${p.precio}\nINVERSION: $${inv}\nGANANCIA LIBRE: $${libre}\nINCLUYE:\n${p.descripcion}\n----------------------------------------`;
      })
      .join("\n\n");
    try {
      await guardarArchivo("paquetes_montenegro_multimedia.txt", new Blob([texto], { type: "text/plain;charset=utf-8" }));
    } catch (e) {
      avisos.error("No se pudo guardar el archivo: " + (e as Error).message);
    }
  }
</script>

<p class="tenue">Al elegir un paquete en un contrato se llenan solos el precio, las horas, lo que incluye y la inversión.</p>

<div class="acciones">
  <button type="button" class="btn btn-primario" onclick={() => abrir()}><IcoAgregar aria-hidden="true" />Nuevo paquete</button>
  <button type="button" class="btn btn-texto" onclick={descargarTxt}><IcoDescargar aria-hidden="true" />Descargar en .txt</button>
</div>

{#if almacen.estado.paquetes.length === 0}
  <div class="vacio"><strong>No hay paquetes.</strong><span>Crea tu primer paquete con su precio y lo que incluye.</span></div>
{:else}
  <ul class="paquetes">
    {#each almacen.estado.paquetes as p (p.id)}
      {@const inv = inversionDePaquete(p, config)}
      <li class="paquete">
        <div class="info">
          <strong>{p.nombre}</strong>
          <span class="tenue pequeno">{plural(num(p.horas), "hora", "horas")}, {plural(extraerPuntosDeTexto(p.descripcion).length, "punto", "puntos")} en lo que incluye</span>
        </div>
        <dl class="cifras">
          <div><dt>Precio</dt><dd class="num">{num(p.precio) > 0 ? dinero(p.precio) : "A cotizar"}</dd></div>
          <div><dt>Inversión</dt><dd class="num">{dinero(inv)}</dd></div>
          <div><dt>Te queda</dt><dd class="num">{num(p.precio) > 0 ? dinero(num(p.precio) - inv) : "Sin precio"}</dd></div>
        </dl>
        <div class="botones">
          <button type="button" class="btn btn-secundario btn-chico" onclick={() => abrir(p)}><IcoEditar aria-hidden="true" />Editar</button>
          <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Borrar {p.nombre}" onclick={() => borrar(p)}><IcoBorrar /></button>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<section class="base pozo" aria-labelledby="t-base">
  <h3 id="t-base">Inversión base</h3>
  <p class="pequeno tenue">Lo que gastas en promedio para producir un paquete (impresiones, USB, marcos, gasolina, ayudantes). Se usa en los paquetes y contratos que no tienen una propia.</p>
  <div class="fila-base">
    <div class="campo">
      <label for="pq-base">Inversión base ($)</label>
      <input id="pq-base" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={almacen.estado.config.inversionBasePaquete} oninput={guardar} />
    </div>
    <button type="button" class="btn btn-secundario" onclick={() => (confirmar = true)}>Aplicar a todos</button>
  </div>
</section>

<Dialogo {abierto} titulo={b.id ? "Editar paquete" : "Nuevo paquete"} ancho alCerrar={() => (abierto = false)}>
  <div class="campo">
    <label for="pq-nombre">Nombre</label>
    <input id="pq-nombre" class="entrada" bind:value={b.nombre} placeholder="Paquete Estándar Foto y Video (6 horas)" aria-invalid={intento && !b.nombre.trim()} />
    <span class="error-campo">{intento && !b.nombre.trim() ? "Escribe el nombre del paquete." : ""}</span>
  </div>
  <div class="rejilla">
    <div class="campo"><label for="pq-horas">Horas de servicio</label><input id="pq-horas" class="entrada num" type="number" inputmode="decimal" min="1" step="any" bind:value={b.horas} /></div>
    <div class="campo"><label for="pq-precio">Precio ($)</label><input id="pq-precio" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={b.precio} /><span class="ayuda">0 si se cotiza aparte.</span></div>
    <div class="campo"><label for="pq-inv">Inversión ($)</label><input id="pq-inv" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={b.inversion} /><span class="ayuda">{num(b.precio) > 0 ? `Te queda ${dinero(num(b.precio) - num(b.inversion))}.` : ""}</span></div>
  </div>
  <fieldset class="incluye">
    <legend>Lo que incluye</legend>
    <p class="tenue pequeno">Cada punto va en la columna de Foto o de Video del contrato.</p>
    <EditorPuntos bind:puntos prefijo="pq-pt" horas={b.horas} alCargarTxt={cargarTxt} />
    <p class="pequeno tenue" role="status">{mensaje}</p>
  </fieldset>
  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={() => (abierto = false)}>Cancelar</button>
    <button type="button" class="btn btn-primario" onclick={guardarPaquete}>Guardar paquete</button>
  {/snippet}
</Dialogo>

<Dialogo abierto={confirmar} titulo="Aplicar a todos" alCerrar={() => (confirmar = false)}>
  <p>Se pondrá <strong class="num">{dinero(config.inversionBasePaquete)}</strong> como inversión de todos los paquetes y de todos los contratos con precio, también los pasados. Cambia el balance de cada mes.</p>
  <p class="tenue pequeno">Podrás deshacerlo justo después.</p>
  {#snippet pie()}
    <button type="button" class="btn btn-secundario" onclick={() => (confirmar = false)}>Cancelar</button>
    <button type="button" class="btn btn-primario" onclick={aplicarATodo}>Aplicar a todos</button>
  {/snippet}
</Dialogo>

<style>
  .paquetes { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .paquete { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-lg); align-items: center; padding: var(--space-md) 0; border-bottom: 1px solid var(--color-rule); }
  .info { display: grid; gap: var(--space-3xs); min-width: 0; }
  .cifras { display: flex; gap: var(--space-lg); margin: 0; }
  .cifras div { display: grid; justify-items: end; }
  .cifras dt { font-size: var(--text-xs); color: var(--color-ink-2); }
  .cifras dd { margin: 0; font-weight: 600; white-space: nowrap; }
  .botones { display: flex; gap: var(--space-2xs); align-items: center; }
  .base { display: grid; gap: var(--space-xs); }
  .base h3 { font-size: var(--text-md); }
  .base p { max-width: 62ch; }
  .fila-base { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: end; }
  .fila-base .campo { width: 12rem; }
  .incluye { margin: 0; padding: 0; border: 0; min-width: 0; display: grid; gap: var(--space-sm); }
  .incluye legend { font-weight: 700; padding: 0; margin-bottom: var(--space-2xs); }
  @media (max-width: 60rem) {
    .paquete { grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-sm) var(--space-md); }
    .cifras { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; }
    .cifras div { justify-items: start; }
    .botones { grid-column: 2; grid-row: 1; }
  }
</style>
