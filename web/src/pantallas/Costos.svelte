<script lang="ts">
  // Costos de producción (antes "Maquila"): cuánto te cuesta cada paquete, tu lista de costos,
  // el muestrario de marcos con foto y los pedidos guardados.
  import { almacen, tocar } from "../lib/datos/almacen.svelte";
  import { editarContrato } from "../lib/datos/acciones";
  import { dinero, num } from "../lib/dominio/dinero";
  import { whatsappPedidoMaquila } from "../lib/dominio/enlaces";
  import { fechaCorta, fechaLocalISO } from "../lib/dominio/fechas";
  import { comprimirFoto, insumosDesdeTexto, TIPOS_INSUMO, totalInversion } from "../lib/dominio/maquila";
  import { COSTOS_MAQUILA_DEFAULT } from "../lib/dominio/predeterminados";
  import { nuevoId, plural } from "../lib/dominio/texto";
  import type { Evento, InsumoMaquila, ItemCalculadora, Marco, OrdenMaquila, TipoInsumo } from "../lib/dominio/tipos";
  import { abrirExterno } from "../lib/app/puente";
  import { cambiarQuery, nav } from "../lib/ruta.svelte";
  import { avisos } from "../lib/ui/avisos.svelte";
  import Dialogo from "../lib/ui/Dialogo.svelte";
  import { IcoAgregar, IcoBorrar, IcoImagen, IcoMensaje } from "../lib/ui/iconos";

  type Vista = "calculadora" | "lista" | "marcos" | "pedidos";
  const VISTAS: { id: Vista; nombre: string }[] = [
    { id: "calculadora", nombre: "Calculadora" },
    { id: "lista", nombre: "Lista de costos" },
    { id: "marcos", nombre: "Marcos" },
    { id: "pedidos", nombre: "Pedidos guardados" },
  ];
  const vista = $derived<Vista>(VISTAS.find((v) => v.id === nav.actual.query.vista)?.id ?? "calculadora");

  const copia = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
  const guardar = () => almacen.guardar();
  const cantSugerida = (nombre: string) => (/4\s*x\s*6/i.test(nombre) ? 50 : 1);

  // ---------------- Calculadora ----------------
  let proyecto = $state("");
  let precioVenta = $state<number | undefined>(undefined);
  let paqueteSel = $state("");
  let contratoSel = $state("");
  let insumoSel = $state("");
  let mensaje = $state("");

  const items = $derived(almacen.estado.calculadoraMaquilaItems);
  const inversion = $derived(totalInversion(items));
  const ganancia = $derived(num(precioVenta) - inversion);
  const margen = $derived(num(precioVenta) > 0 ? Math.round((ganancia / num(precioVenta)) * 100) : 0);
  const contratos = $derived([...almacen.estado.eventos].reverse());

  function sumar(cant: number, desc: string, costo: number) {
    const lista = almacen.estado.calculadoraMaquilaItems;
    const ya = lista.find((i) => i.desc === desc);
    if (ya) ya.cant = num(ya.cant) + cant;
    else lista.push({ cant, desc, costo: num(costo) });
    guardar();
  }

  function agregarDeLaLista() {
    const ins = almacen.estado.catalogoMaquila.find((x) => x.id === insumoSel);
    if (!ins) return;
    sumar(cantSugerida(ins.nombre), ins.nombre, ins.costo);
    insumoSel = "";
  }

  function renglonVacio() {
    const lista = almacen.estado.calculadoraMaquilaItems;
    lista.push({ cant: 1, desc: "", costo: 0 });
    guardar();
    const i = lista.length - 1;
    requestAnimationFrame(() => document.getElementById(`ca-d-${i}`)?.focus());
  }

  function sanear(it: ItemCalculadora) {
    it.cant = Math.max(1, num(it.cant) || 1);
    it.costo = Math.max(0, num(it.costo));
    guardar();
  }

  function quitar(i: number) {
    almacen.estado.calculadoraMaquilaItems.splice(i, 1);
    guardar();
  }

  function vaciar() {
    const antes = $state.snapshot(almacen.estado.calculadoraMaquilaItems) as ItemCalculadora[];
    const nombre = proyecto;
    almacen.estado.calculadoraMaquilaItems = [];
    proyecto = "";
    guardar();
    avisos.conDeshacer("La calculadora quedó vacía.", () => {
      almacen.estado.calculadoraMaquilaItems = antes;
      proyecto = nombre;
      guardar();
    });
  }

  function cargarInsumos(texto: string, de: string) {
    const det = insumosDesdeTexto(texto, almacen.estado.catalogoMaquila);
    if (det.length) {
      almacen.estado.calculadoraMaquilaItems = det;
      guardar();
      mensaje = `Se cargaron ${plural(det.length, "insumo", "insumos")} de lo que incluye ${de}. Revisa cantidades y agrega lo que falte.`;
    } else {
      mensaje = `No encontré impresiones, marcos, USB ni DVD en lo que incluye ${de}. Agrégalos a mano.`;
    }
  }

  function cargarPaquete() {
    const p = almacen.estado.paquetes.find((x) => x.id === paqueteSel);
    if (!p) return;
    proyecto = p.nombre;
    precioVenta = num(p.precio);
    cargarInsumos(p.descripcion || "", p.nombre);
  }

  function cargarContrato() {
    const ev = almacen.estado.eventos.find((x) => x.id === contratoSel);
    if (!ev) return;
    proyecto = `${ev.cliente} (${ev.paqueteNombre || "Contrato"})`;
    precioVenta = num(ev.total);
    cargarInsumos(ev.detalles || "", `el contrato de ${ev.cliente}`);
  }

  function aplicarAlContrato() {
    const ev = almacen.estado.eventos.find((x) => x.id === contratoSel);
    if (!ev) {
      mensaje = "Elige primero el contrato del cliente.";
      document.getElementById("co-ev")?.focus();
      return;
    }
    const antes: Partial<Evento> = { inversionPaquete: ev.inversionPaquete, total: ev.total };
    const cambios: Partial<Evento> = { inversionPaquete: inversion };
    if (num(ev.total) === 0 && num(precioVenta) > 0) cambios.total = num(precioVenta);
    editarContrato(ev.id, cambios);
    mensaje = "";
    avisos.conDeshacer(`Inversión de ${dinero(inversion)} aplicada al contrato de ${ev.cliente}. Le queda libre ${dinero(Math.max(0, num(ev.total) - inversion))}.`, () => editarContrato(ev.id, antes));
  }

  function guardarPedido() {
    if (!items.length) {
      mensaje = "Agrega al menos un insumo antes de guardar el pedido.";
      return;
    }
    const orden: OrdenMaquila = {
      id: nuevoId("ordm"),
      fecha: fechaLocalISO(),
      nombre: proyecto.trim() || "Pedido de producción",
      items: $state.snapshot(items) as ItemCalculadora[],
      totalInversion: inversion,
      precioVenta: num(precioVenta),
      ganancia,
      estado: "En Laboratorio / Maquila",
    };
    almacen.estado.ordenesMaquila.unshift(orden);
    guardar();
    mensaje = "";
    avisos.mostrar(`Pedido "${orden.nombre}" guardado. Lo ves en Pedidos guardados.`);
  }

  function pedirPorWhatsApp() {
    if (!items.length) {
      mensaje = "Agrega primero lo que vas a pedir.";
      return;
    }
    abrirExterno(whatsappPedidoMaquila(proyecto.trim() || "Pedido", $state.snapshot(items) as ItemCalculadora[], almacen.estado.config.negocio));
  }

  // ---------------- Lista de costos ----------------
  let nuevo = $state<{ nombre: string; tipo: TipoInsumo; costo: number | undefined }>({ nombre: "", tipo: "BASICO", costo: undefined });
  let intentoNuevo = $state(false);

  const grupos = $derived.by(() => {
    const lista = almacen.estado.catalogoMaquila;
    const conocidos = new Set<string>(TIPOS_INSUMO.map((t) => t.id));
    const g: { id: string; nombre: string; insumos: InsumoMaquila[] }[] = TIPOS_INSUMO.map((t) => ({ id: t.id, nombre: t.nombre, insumos: lista.filter((x) => x.tipo === t.id) }));
    const otros = lista.filter((x) => !conocidos.has(x.tipo));
    if (otros.length) g.push({ id: "OTRO", nombre: "Otros", insumos: otros });
    return g.filter((x) => x.insumos.length);
  });

  function agregarInsumo() {
    intentoNuevo = true;
    if (!nuevo.nombre.trim()) {
      document.getElementById("li-nombre")?.focus();
      return;
    }
    almacen.estado.catalogoMaquila.push(tocar({ id: nuevoId("mq"), nombre: nuevo.nombre.trim(), tipo: nuevo.tipo, costo: Math.max(0, num(nuevo.costo)) }));
    nuevo = { nombre: "", tipo: nuevo.tipo, costo: undefined };
    intentoNuevo = false;
    guardar();
    document.getElementById("li-nombre")?.focus();
  }

  function cambiarInsumo(ins: InsumoMaquila, campo: "nombre" | "tipo" | "costo", valor: string) {
    if (campo === "costo") {
      const costo = Math.max(0, num(valor));
      ins.costo = costo;
      // Si ese insumo ya está en la calculadora, se actualiza su costo también
      for (const it of almacen.estado.calculadoraMaquilaItems) if (it.desc === ins.nombre) it.costo = costo;
    } else if (campo === "nombre") {
      if (valor.trim()) ins.nombre = valor.trim();
    } else {
      ins.tipo = valor as TipoInsumo;
    }
    tocar(ins);
    guardar();
  }

  function quitarInsumo(ins: InsumoMaquila) {
    const lista = almacen.estado.catalogoMaquila;
    const i = lista.indexOf(ins);
    if (i < 0) return;
    const [q] = lista.splice(i, 1);
    guardar();
    avisos.conDeshacer(`${q.nombre} quitado de la lista.`, () => {
      lista.splice(Math.min(i, lista.length), 0, q);
      guardar();
    });
  }

  function restaurarLista() {
    const antes = $state.snapshot(almacen.estado.catalogoMaquila) as InsumoMaquila[];
    almacen.estado.catalogoMaquila = copia(COSTOS_MAQUILA_DEFAULT);
    guardar();
    avisos.conDeshacer("Se restauraron los costos de fábrica.", () => {
      almacen.estado.catalogoMaquila = antes;
      guardar();
    });
  }

  // ---------------- Marcos ----------------
  let marco = $state<{ nombre: string; precio: number | undefined; foto: string }>({ nombre: "", precio: undefined, foto: "" });
  let intentoMarco = $state(false);
  let leyendoFoto = $state(false);
  let ampliado = $state<Marco | null>(null);
  let inputFoto: HTMLInputElement | undefined = $state();
  let fotoPara = "";

  function elegirFoto(id: string) {
    fotoPara = id;
    inputFoto?.click();
  }

  async function alElegirFoto(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = "";
    if (!archivo) return;
    leyendoFoto = true;
    try {
      const datos = await comprimirFoto(archivo);
      if (!fotoPara) marco.foto = datos;
      else {
        const m = almacen.estado.marcosCatalogo.find((x) => x.id === fotoPara);
        if (m) {
          m.foto = datos;
          tocar(m);
          guardar();
        }
      }
    } catch {
      avisos.error("No se pudo leer esa foto. Prueba con otra en JPG o PNG.");
    } finally {
      leyendoFoto = false;
    }
  }

  function guardarMarco() {
    intentoMarco = true;
    const nombre = marco.nombre.trim();
    if (!nombre) {
      document.getElementById("mc-nombre")?.focus();
      return;
    }
    const precio = Math.max(0, num(marco.precio));
    almacen.estado.marcosCatalogo.unshift(tocar({ id: nuevoId("mrc"), nombre, precio, foto: marco.foto }));
    // También queda en la lista de costos, para usarlo en la calculadora
    almacen.estado.catalogoMaquila.push(tocar({ id: nuevoId("mq"), nombre: `Marco: ${nombre}`, tipo: "MARCO" as TipoInsumo, costo: precio }));
    marco = { nombre: "", precio: undefined, foto: "" };
    intentoMarco = false;
    guardar();
  }

  function cambiarMarco(m: Marco, campo: "nombre" | "precio", valor: string) {
    const enLista = almacen.estado.catalogoMaquila.find((x) => x.tipo === "MARCO" && x.nombre === `Marco: ${m.nombre}`);
    if (campo === "precio") {
      m.precio = Math.max(0, num(valor));
      if (enLista) enLista.costo = m.precio;
    } else if (valor.trim()) {
      m.nombre = valor.trim();
      if (enLista) enLista.nombre = `Marco: ${m.nombre}`;
    }
    tocar(m);
    guardar();
  }

  function quitarMarco(m: Marco) {
    const lista = almacen.estado.marcosCatalogo;
    const i = lista.indexOf(m);
    if (i < 0) return;
    const [q] = lista.splice(i, 1);
    guardar();
    avisos.conDeshacer(`Marco ${q.nombre} borrado.`, () => {
      lista.splice(Math.min(i, lista.length), 0, q);
      guardar();
    });
  }

  // ---------------- Pedidos guardados ----------------
  function cargarPedido(o: OrdenMaquila) {
    almacen.estado.calculadoraMaquilaItems = copia(o.items || []);
    proyecto = o.nombre;
    precioVenta = num(o.precioVenta);
    guardar();
    cambiarQuery({ vista: undefined });
  }

  function quitarPedido(o: OrdenMaquila) {
    const lista = almacen.estado.ordenesMaquila;
    const i = lista.indexOf(o);
    if (i < 0) return;
    const [q] = lista.splice(i, 1);
    guardar();
    avisos.conDeshacer(`Pedido ${q.nombre} borrado.`, () => {
      lista.splice(Math.min(i, lista.length), 0, q);
      guardar();
    });
  }
</script>

<header class="cabeza">
  <h1>Costos de producción</h1>
  <p class="tenue">Lo que te cuesta cada paquete: impresiones, marcos, USB, pagos y gastos. Lo que queda es tu ganancia libre.</p>
</header>

<div class="segmentado vistas" role="group" aria-label="Qué ver">
  {#each VISTAS as v (v.id)}
    <button type="button" aria-pressed={vista === v.id} onclick={() => cambiarQuery({ vista: v.id === "calculadora" ? undefined : v.id })}>{v.nombre}</button>
  {/each}
</div>

<input type="file" accept="image/*" hidden bind:this={inputFoto} onchange={alElegirFoto} />

{#if vista === "calculadora"}
  <section class="seccion" aria-labelledby="t-cargar">
    <h2 id="t-cargar">Calcular un paquete o un contrato</h2>
    <div class="rejilla-2">
      <div class="campo">
        <label for="co-paq">Paquete</label>
        <div class="con-boton">
          <select id="co-paq" class="entrada" bind:value={paqueteSel}>
            <option value="">Elige un paquete</option>
            {#each almacen.estado.paquetes as p (p.id)}<option value={p.id}>{p.nombre}, {dinero(p.precio)}</option>{/each}
          </select>
          <button type="button" class="btn btn-secundario" disabled={!paqueteSel} onclick={cargarPaquete}>Cargar</button>
        </div>
      </div>
      <div class="campo">
        <label for="co-ev">Contrato de un cliente</label>
        <div class="con-boton">
          <select id="co-ev" class="entrada" bind:value={contratoSel}>
            <option value="">Elige un contrato</option>
            {#each contratos as ev (ev.id)}<option value={ev.id}>{ev.cliente}, {fechaCorta(ev.fecha)}, {dinero(ev.total)}</option>{/each}
          </select>
          <button type="button" class="btn btn-secundario" disabled={!contratoSel} onclick={cargarContrato}>Cargar</button>
        </div>
      </div>
    </div>
    <p class="mensaje pequeno" role="status">{mensaje}</p>
  </section>

  <section class="seccion" aria-labelledby="t-insumos">
    <div class="encabezado-seccion">
      <h2 id="t-insumos">Insumos</h2>
      {#if items.length}<button type="button" class="btn btn-texto btn-chico" onclick={vaciar}>Vaciar</button>{/if}
    </div>
    <div class="rejilla-2">
      <div class="campo"><label for="co-proy">Nombre del pedido</label><input id="co-proy" class="entrada" bind:value={proyecto} placeholder="Boda Ana y Luis" /></div>
      <div class="campo">
        <label for="co-add">Agregar de tu lista de costos</label>
        <div class="con-boton">
          <select id="co-add" class="entrada" bind:value={insumoSel}>
            <option value="">Elige un insumo</option>
            {#each grupos as g (g.id)}
              <optgroup label={g.nombre}>{#each g.insumos as ins (ins.id)}<option value={ins.id}>{ins.nombre}, {dinero(ins.costo)}</option>{/each}</optgroup>
            {/each}
          </select>
          <button type="button" class="btn btn-secundario" disabled={!insumoSel} onclick={agregarDeLaLista}><IcoAgregar aria-hidden="true" />Agregar</button>
        </div>
      </div>
    </div>

    {#if items.length}
      <table class="tabla tabla-items">
        <thead><tr><th>Cant.</th><th>Insumo</th><th class="num">Costo c/u</th><th class="num">Importe</th><th><span class="sr">Quitar</span></th></tr></thead>
        <tbody>
          {#each items as it, i (i)}
            <tr>
              <td><label class="sr" for="ca-c-{i}">Cantidad</label><input id="ca-c-{i}" class="entrada entrada-chica num cant" type="number" inputmode="numeric" min="1" bind:value={it.cant} onchange={() => sanear(it)} /></td>
              <td><label class="sr" for="ca-d-{i}">Insumo</label><input id="ca-d-{i}" class="entrada entrada-chica" bind:value={it.desc} onchange={guardar} /></td>
              <td class="num"><label class="sr" for="ca-p-{i}">Costo por pieza</label><input id="ca-p-{i}" class="entrada entrada-chica num precio" type="number" inputmode="decimal" min="0" step="any" bind:value={it.costo} onchange={() => sanear(it)} /></td>
              <td class="num importe">{dinero((num(it.cant) || 1) * num(it.costo))}</td>
              <td><button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Quitar {it.desc || 'renglón'}" onclick={() => quitar(i)}><IcoBorrar /></button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}
      <p class="tenue pequeno">Carga un paquete o un contrato, o agrega insumos de tu lista.</p>
    {/if}
    <button type="button" class="btn btn-texto btn-chico agregar" onclick={renglonVacio}><IcoAgregar aria-hidden="true" />Agregar renglón</button>
  </section>

  <section class="seccion" aria-labelledby="t-resultado">
    <h2 id="t-resultado">Resultado</h2>
    <div class="resultado">
      <div class="campo venta">
        <label for="co-venta">Precio de venta ($)</label>
        <input id="co-venta" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={precioVenta} />
      </div>
      <dl class="totales">
        <div><dt>Te cuesta producirlo</dt><dd class="num">{dinero(inversion)}</dd></div>
        <div><dt>Lo vendes en</dt><dd class="num">{dinero(precioVenta)}</dd></div>
        <div class="libre" class:negativo={ganancia < 0}><dt>Te queda libre</dt><dd class="num">{dinero(ganancia)}{num(precioVenta) > 0 ? ` (${margen}%)` : ""}</dd></div>
      </dl>
    </div>
    <div class="acciones">
      <button type="button" class="btn btn-primario" onclick={aplicarAlContrato}>Aplicar inversión al contrato</button>
      <button type="button" class="btn btn-secundario" onclick={guardarPedido}>Guardar pedido</button>
      <button type="button" class="btn btn-secundario" onclick={pedirPorWhatsApp}><IcoMensaje aria-hidden="true" />Pedir por WhatsApp</button>
    </div>
    <p class="tenue pequeno">“Aplicar inversión” descuenta este costo de lo que te deja el contrato elegido arriba, para que el balance del mes sea real.</p>
  </section>
{:else if vista === "lista"}
  <section class="seccion" aria-labelledby="t-nuevo-insumo">
    <h2 id="t-nuevo-insumo">Agregar a la lista</h2>
    <form class="nuevo" onsubmit={(e) => { e.preventDefault(); agregarInsumo(); }} novalidate>
      <div class="campo">
        <label for="li-nombre">Nombre</label>
        <input id="li-nombre" class="entrada" bind:value={nuevo.nombre} placeholder="Fotografía impresa 5x7" aria-invalid={intentoNuevo && !nuevo.nombre.trim()} />
        <span class="error-campo">{intentoNuevo && !nuevo.nombre.trim() ? "Escribe el nombre." : ""}</span>
      </div>
      <div class="campo">
        <label for="li-tipo">Tipo</label>
        <select id="li-tipo" class="entrada" bind:value={nuevo.tipo}>{#each TIPOS_INSUMO as t (t.id)}<option value={t.id}>{t.nombre}</option>{/each}</select>
        <span class="ayuda"></span>
      </div>
      <div class="campo">
        <label for="li-costo">Costo ($)</label>
        <input id="li-costo" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={nuevo.costo} />
        <span class="ayuda"></span>
      </div>
      <button type="submit" class="btn btn-primario"><IcoAgregar aria-hidden="true" />Agregar</button>
    </form>
  </section>

  {#each grupos as g (g.id)}
    <section class="seccion" aria-labelledby="t-g-{g.id}">
      <h2 id="t-g-{g.id}">{g.nombre}</h2>
      <table class="tabla tabla-lista">
        <thead><tr><th>Nombre</th><th>Tipo</th><th class="num">Costo</th><th><span class="sr">Acciones</span></th></tr></thead>
        <tbody>
          {#each g.insumos as ins (ins.id)}
            <tr>
              <td><label class="sr" for="li-n-{ins.id}">Nombre</label><input id="li-n-{ins.id}" class="entrada entrada-chica" value={ins.nombre} onchange={(e) => cambiarInsumo(ins, "nombre", e.currentTarget.value)} /></td>
              <td><label class="sr" for="li-t-{ins.id}">Tipo de {ins.nombre}</label><select id="li-t-{ins.id}" class="entrada entrada-chica" value={ins.tipo} onchange={(e) => cambiarInsumo(ins, "tipo", e.currentTarget.value)}>{#each TIPOS_INSUMO as t (t.id)}<option value={t.id}>{t.nombre}</option>{/each}</select></td>
              <td class="num"><label class="sr" for="li-c-{ins.id}">Costo de {ins.nombre}</label><input id="li-c-{ins.id}" class="entrada entrada-chica num precio" type="number" inputmode="decimal" min="0" step="any" value={ins.costo} onchange={(e) => cambiarInsumo(ins, "costo", e.currentTarget.value)} /></td>
              <td class="fin">
                <button type="button" class="btn btn-texto btn-chico" onclick={() => { sumar(cantSugerida(ins.nombre), ins.nombre, ins.costo); avisos.mostrar(`${ins.nombre} agregado a la calculadora.`); }}>Usar</button>
                <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Quitar {ins.nombre}" onclick={() => quitarInsumo(ins)}><IcoBorrar /></button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/each}
  <div class="seccion">
    <button type="button" class="btn btn-secundario restaurar" onclick={restaurarLista}>Restaurar costos de fábrica</button>
  </div>
{:else if vista === "marcos"}
  <section class="seccion" aria-labelledby="t-nuevo-marco">
    <h2 id="t-nuevo-marco">Nuevo marco</h2>
    <form class="nuevo-marco" onsubmit={(e) => { e.preventDefault(); guardarMarco(); }} novalidate>
      <button type="button" class="foto-nueva" onclick={() => elegirFoto("")} aria-label={marco.foto ? "Cambiar la foto del marco nuevo" : "Elegir foto del marco nuevo"} disabled={leyendoFoto}>
        {#if marco.foto}<img src={marco.foto} alt="" />{:else}<IcoImagen aria-hidden="true" /><span>{leyendoFoto ? "Leyendo foto…" : "Foto (opcional)"}</span>{/if}
      </button>
      <div class="datos-marco">
        <div class="campo">
          <label for="mc-nombre">Nombre o medida</label>
          <input id="mc-nombre" class="entrada" bind:value={marco.nombre} placeholder="Marco 16x20 clásico dorado" aria-invalid={intentoMarco && !marco.nombre.trim()} />
          <span class="error-campo">{intentoMarco && !marco.nombre.trim() ? "Escribe el nombre o la medida." : ""}</span>
        </div>
        <div class="campo">
          <label for="mc-precio">Precio aproximado ($)</label>
          <input id="mc-precio" class="entrada num" type="number" inputmode="decimal" min="0" step="any" bind:value={marco.precio} />
          <span class="ayuda">También queda en tu lista de costos.</span>
        </div>
        <button type="submit" class="btn btn-primario">Guardar marco</button>
      </div>
    </form>
  </section>

  <section class="seccion" aria-labelledby="t-marcos">
    <h2 id="t-marcos">Tu muestrario <span class="tenue pequeno">({plural(almacen.estado.marcosCatalogo.length, "marco", "marcos")})</span></h2>
    {#if almacen.estado.marcosCatalogo.length === 0}
      <div class="vacio"><strong>Aún no hay marcos.</strong><span>Toma una foto de cada marco, ponle nombre y precio, y enséñalo a tus clientes desde aquí.</span></div>
    {:else}
      <ul class="galeria">
        {#each almacen.estado.marcosCatalogo as m (m.id)}
          <li class="marco">
            <button type="button" class="foto" onclick={() => (ampliado = m)} aria-label="Ver {m.nombre} en grande">
              {#if m.foto}<img src={m.foto} alt="" loading="lazy" />{:else}<span class="sin-foto"><IcoImagen aria-hidden="true" /></span>{/if}
            </button>
            <div class="campo"><label class="sr" for="mc-n-{m.id}">Nombre</label><input id="mc-n-{m.id}" class="entrada entrada-chica" value={m.nombre} onchange={(e) => cambiarMarco(m, "nombre", e.currentTarget.value)} /></div>
            <div class="campo"><label class="sr" for="mc-p-{m.id}">Precio de {m.nombre}</label><input id="mc-p-{m.id}" class="entrada entrada-chica num" type="number" inputmode="decimal" min="0" step="any" value={m.precio} onchange={(e) => cambiarMarco(m, "precio", e.currentTarget.value)} /></div>
            <div class="acciones">
              <button type="button" class="btn btn-texto btn-chico" onclick={() => elegirFoto(m.id)} disabled={leyendoFoto}>{m.foto ? "Cambiar foto" : "Poner foto"}</button>
              <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Borrar {m.nombre}" onclick={() => quitarMarco(m)}><IcoBorrar /></button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{:else}
  <section class="seccion" aria-labelledby="t-pedidos">
    <h2 id="t-pedidos" class="sr">Pedidos guardados</h2>
    {#if almacen.estado.ordenesMaquila.length === 0}
      <div class="vacio"><strong>No hay pedidos guardados.</strong><span>En la calculadora, arma un pedido y toca “Guardar pedido” para tener el historial de lo que mandaste a imprimir.</span></div>
    {:else}
      <ul class="pedidos">
        {#each almacen.estado.ordenesMaquila as o (o.id)}
          <li class="pedido">
            <div class="pedido-cabeza">
              <strong>{o.nombre}</strong>
              <span class="tenue pequeno">{fechaCorta(o.fecha)}</span>
            </div>
            <p class="tenue pequeno">{(o.items || []).map((it) => `${num(it.cant) || 1} x ${it.desc}`).join("; ")}</p>
            <dl class="cifras-pedido">
              <div><dt>Costo</dt><dd class="num">{dinero(o.totalInversion)}</dd></div>
              <div><dt>Venta</dt><dd class="num">{dinero(o.precioVenta)}</dd></div>
              <div><dt>Libre</dt><dd class="num">{dinero(o.ganancia)}</dd></div>
            </dl>
            <div class="acciones">
              <button type="button" class="btn btn-secundario btn-chico" onclick={() => cargarPedido(o)}>Abrir en la calculadora</button>
              <button type="button" class="btn btn-icono btn-chico btn-texto" aria-label="Borrar el pedido {o.nombre}" onclick={() => quitarPedido(o)}><IcoBorrar /></button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<Dialogo abierto={ampliado !== null} titulo={ampliado?.nombre ?? "Marco"} alCerrar={() => (ampliado = null)}>
  {#if ampliado}
    {#if ampliado.foto}<img class="foto-grande" src={ampliado.foto} alt={ampliado.nombre} />{:else}<div class="sin-foto grande"><IcoImagen aria-hidden="true" /><span>Sin foto</span></div>{/if}
    <p class="precio-grande num">Precio aproximado: {dinero(ampliado.precio)}</p>
  {/if}
</Dialogo>

<style>
  .cabeza { display: grid; gap: var(--space-2xs); margin-bottom: var(--space-md); }
  .cabeza p { max-width: 60ch; }
  .vistas { margin-bottom: var(--space-xl); }
  .con-boton { display: flex; gap: var(--space-xs); }
  .con-boton .entrada { flex: 1; min-width: 0; }
  .mensaje { min-height: 1lh; color: var(--color-ink-2); }
  .tabla-items td { vertical-align: middle; padding: var(--space-2xs) var(--space-xs); }
  .cant { width: 4.5rem; }
  .precio { width: 6.5rem; text-align: right; }
  .importe { white-space: nowrap; font-weight: 600; }
  .agregar { justify-self: start; }
  .resultado { display: grid; grid-template-columns: minmax(0, 14rem) minmax(0, 24rem); gap: var(--space-xl); align-items: start; }
  .totales { display: grid; gap: var(--space-2xs); margin: 0; }
  .totales div { display: flex; justify-content: space-between; gap: var(--space-md); }
  .totales dt { color: var(--color-ink-2); }
  .totales dd { margin: 0; font-weight: 600; }
  .libre { padding-top: var(--space-2xs); border-top: 1px solid var(--color-rule); font-size: var(--text-lg); }
  .libre dt, .libre dd { color: var(--color-success); font-weight: 700; }
  .libre.negativo dt, .libre.negativo dd { color: var(--color-error); }

  .nuevo { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1.2fr) minmax(0, 1fr) auto; gap: var(--space-sm); align-items: center; }
  .nuevo .btn { margin-top: var(--space-xs); }
  .tabla-lista td { vertical-align: middle; padding: var(--space-2xs) var(--space-xs); }
  .tabla-lista td:first-child { width: 50%; }
  .fin { white-space: nowrap; text-align: right; }
  .restaurar { justify-self: start; }

  .nuevo-marco { display: grid; grid-template-columns: 11rem minmax(0, 1fr); gap: var(--space-lg); align-items: start; max-width: 44rem; }
  .datos-marco { display: grid; gap: var(--space-xs); justify-items: stretch; }
  .datos-marco .btn { justify-self: start; }
  .foto-nueva { display: grid; place-items: center; align-content: center; gap: var(--space-2xs); aspect-ratio: 4 / 5; width: 100%; padding: 0; border: 1px dashed var(--color-muted); border-radius: var(--radius-card); background: var(--color-paper-2); color: var(--color-ink-2); font: inherit; font-size: var(--text-sm); cursor: pointer; overflow: hidden; }
  .foto-nueva :global(svg) { width: 28px; height: 28px; }
  .foto-nueva img { width: 100%; height: 100%; object-fit: cover; }
  .foto-nueva:focus-visible, .foto:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  @media (hover: hover) { .foto-nueva:hover:not(:disabled) { background: var(--color-paper-3); } }
  .galeria { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-lg) var(--space-md); grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr)); }
  .marco { display: grid; gap: var(--space-2xs); align-content: start; }
  .foto { display: block; aspect-ratio: 4 / 5; width: 100%; padding: 0; border: 0; border-radius: var(--radius-control); background: var(--color-paper-3); overflow: hidden; cursor: zoom-in; }
  .foto img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .sin-foto { display: grid; place-items: center; width: 100%; height: 100%; color: var(--color-muted); }
  .sin-foto :global(svg) { width: 32px; height: 32px; }
  .sin-foto.grande { aspect-ratio: 4 / 3; gap: var(--space-xs); align-content: center; background: var(--color-paper-2); border-radius: var(--radius-control); }
  .marco .acciones { justify-content: space-between; }
  .foto-grande { width: 100%; max-height: 60dvh; object-fit: contain; border-radius: var(--radius-control); background: var(--color-paper-3); }
  .precio-grande { font-size: var(--text-lg); font-weight: 700; }

  .pedidos { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--color-rule); }
  .pedido { display: grid; gap: var(--space-xs); padding: var(--space-md) 0; border-bottom: 1px solid var(--color-rule); }
  .pedido-cabeza { display: flex; justify-content: space-between; gap: var(--space-sm); flex-wrap: wrap; align-items: baseline; }
  .pedido p { max-width: 70ch; }
  .cifras-pedido { display: flex; flex-wrap: wrap; gap: var(--space-lg); margin: 0; }
  .cifras-pedido div { display: grid; }
  .cifras-pedido dt { font-size: var(--text-xs); color: var(--color-ink-2); }
  .cifras-pedido dd { margin: 0; font-weight: 600; }

  @media (max-width: 60rem) {
    .resultado { grid-template-columns: minmax(0, 1fr); gap: var(--space-md); }
    .nuevo { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    .nuevo .campo:first-child { grid-column: 1 / -1; }
    .nuevo .btn { grid-column: 1 / -1; justify-self: start; margin-top: 0; }
  }
  @media (max-width: 40rem) {
    .tabla-items thead, .tabla-lista thead { display: none; }
    .tabla-items tr { display: grid; grid-template-columns: 4rem minmax(0, 1fr) auto; gap: var(--space-2xs); padding: var(--space-xs) 0; border-bottom: 1px solid var(--color-rule); }
    .tabla-items td, .tabla-lista td { display: block; padding: 0; border: 0; }
    .tabla-items td:nth-child(2) { grid-column: 2 / -1; }
    .tabla-items td:nth-child(3) { grid-column: 1 / span 2; }
    .tabla-items td:nth-child(4) { grid-row: 2; grid-column: 2; align-self: center; text-align: right; }
    .tabla-items td:nth-child(5) { grid-row: 2; grid-column: 3; }
    .tabla-items td:nth-child(3) .precio { width: 100%; text-align: left; }
    .tabla-lista tr { display: grid; grid-template-columns: minmax(0, 1fr) 6.5rem; gap: var(--space-2xs) var(--space-xs); padding: var(--space-sm) 0; border-bottom: 1px solid var(--color-rule); }
    .tabla-lista td:first-child { width: auto; grid-column: 1 / -1; }
    .tabla-lista .precio { width: 100%; }
    .tabla-lista td.fin { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: var(--space-2xs); }
    .nuevo-marco { grid-template-columns: 7.5rem minmax(0, 1fr); gap: var(--space-md); }
    .galeria { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .acciones .btn-primario { flex: 1 1 100%; }
  }
</style>
