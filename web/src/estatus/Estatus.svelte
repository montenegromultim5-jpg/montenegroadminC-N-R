<script lang="ts">
  // Lo que ve el cliente al escanear el QR: en qué va su evento o pedido, qué incluye y cuánto le falta pagar.
  import { onMount } from "svelte";
  import logo from "../assets/logo-montenegro.png";
  import { dinero } from "../lib/dominio/dinero";
  import { fechaLarga } from "../lib/dominio/fechas";
  import { FIREBASE_URL_DEFAULT } from "../lib/dominio/servidor";
  import type { EstatusPublico } from "../lib/datos/portal.svelte";

  type Fase = "cargando" | "sin-codigo" | "no-encontrado" | "error" | "listo";

  const params = new URLSearchParams(location.search);
  const codigo = (params.get("c") || "").trim();
  const hostParam = (params.get("b") || "").trim().toLowerCase();
  // Solo bases de Firebase (para que nadie pueda usar esta página con datos de otro lado)
  const host = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)$/.test(hostParam) ? hostParam : new URL(FIREBASE_URL_DEFAULT).host;
  const codigoValido = /^[A-Za-z0-9]{6,40}$/.test(codigo);

  let fase = $state<Fase>(codigoValido ? "cargando" : "sin-codigo");
  let e = $state<EstatusPublico | null>(null);
  let leido = $state(0);

  // Color de cada etapa (como en el panel): por iniciar gris, edición ámbar, selección violeta, listo azul, entregado verde
  const COLORES_CONTRATO = ["gris", "ambar", "violeta", "azul", "verde"];
  const COLORES_NOTA = ["gris", "ambar", "azul", "verde"];

  async function cargar() {
    if (!codigoValido) return;
    try {
      const r = await fetch(`https://${host}/estatus/${codigo}.json`, { cache: "no-store" });
      if (r.status === 401 || r.status === 403) {
        fase = "no-encontrado";
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as EstatusPublico | null;
      if (!d || typeof d !== "object" || !Array.isArray(d.pasos)) {
        fase = e ? "listo" : "no-encontrado";
        return;
      }
      e = d;
      leido = Date.now();
      fase = "listo";
      document.title = `${d.tipo === "contrato" ? "Tu evento" : "Tu pedido"} · ${d.negocio || "Montenegro Multimedia"}`;
    } catch {
      if (!e) fase = "error";
    }
  }

  onMount(() => {
    void cargar();
    // Se actualiza solo cada minuto y al volver a la página
    const t = setInterval(() => document.visibilityState === "visible" && cargar(), 60_000);
    const alVolver = () => document.visibilityState === "visible" && Date.now() - leido > 15_000 && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  });

  const colores = $derived(e?.tipo === "nota" ? COLORES_NOTA : COLORES_CONTRATO);
  const actual = $derived(e ? e.pasos[Math.min(e.paso, e.pasos.length - 1)] : null);
  const queEs = $derived(e?.tipo === "contrato" ? "tu evento" : "tu pedido");
  const avance = $derived(e?.dinero && e.dinero.total > 0 ? Math.min(100, Math.round((e.dinero.pagado / e.dinero.total) * 100)) : 0);
  const telefono = $derived(e?.tel ? (e.tel.length === 10 ? "52" + e.tel : e.tel) : "");
  const mensaje = $derived(
    e ? `Hola${e.cliente ? `, soy ${e.cliente}` : ""}. Quiero preguntar por ${queEs}${e.folio ? ` (nota ${e.folio})` : ""}. Código: ${codigo}` : "",
  );

  function hace(ms: number): string {
    if (!ms) return "";
    const min = Math.round((Date.now() - ms) / 60000);
    if (min < 2) return "hace un momento";
    if (min < 60) return `hace ${min} minutos`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} ${h === 1 ? "hora" : "horas"}`;
    const d = Math.round(h / 24);
    return d < 30 ? `hace ${d} ${d === 1 ? "día" : "días"}` : `el ${new Date(ms).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}`;
  }

  const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
</script>

<div class="pagina">
  <header class="barra">
    <img src={logo} alt={e?.negocio || "Montenegro Fotografía y Video"} width="150" height="50" />
  </header>

  <main class="contenido">
    {#if fase === "cargando"}
      <div class="tarjeta centro" aria-busy="true">
        <span class="girando" aria-hidden="true"></span>
        <p>Buscando tu trabajo…</p>
      </div>
    {:else if fase === "sin-codigo"}
      <div class="tarjeta centro">
        <h1>Escanea el código de tu nota o contrato</h1>
        <p class="tenue">Con tu cámara, apunta al código QR impreso y abre el enlace para ver en qué va tu trabajo.</p>
      </div>
    {:else if fase === "no-encontrado"}
      <div class="tarjeta centro">
        <h1>No encontramos este trabajo</h1>
        <p class="tenue">Puede que el código esté incompleto o que el estudio todavía no lo haya publicado. Escríbenos y con gusto te decimos cómo va.</p>
      </div>
    {:else if fase === "error"}
      <div class="tarjeta centro">
        <h1>No pudimos cargar tu estatus</h1>
        <p class="tenue">Revisa tu conexión a internet e intenta de nuevo.</p>
        <button type="button" class="boton" onclick={() => { fase = "cargando"; cargar(); }}>Intentar de nuevo</button>
      </div>
    {:else if e && actual}
      <section class="saludo aparece">
        <p class="eyebrow">{e.tipo === "contrato" ? "Tu evento" : "Tu pedido"}{e.folio ? ` · Nota ${e.folio}` : ""}</p>
        <h1>{e.cliente ? `Hola, ${e.cliente}` : "Hola"}</h1>
        <p class="tenue">{e.tipo === "contrato" ? e.titulo : "Este es el avance de tu pedido."}{e.fecha ? ` · ${conMayuscula(fechaLarga(e.fecha))}` : ""}</p>
      </section>

      <section class="tarjeta ahora tono-{colores[e.paso] || 'turquesa'} aparece" aria-labelledby="t-ahora">
        <p class="eyebrow">Así va {queEs}</p>
        <h2 id="t-ahora">{actual[0]}</h2>
        <p>{actual[1]}</p>
        {#if e.entregado}<p class="chip verde">Entregado el {fechaLarga(e.entregado, false)}</p>{/if}
      </section>

      <section class="tarjeta" aria-labelledby="t-pasos">
        <h2 id="t-pasos" class="h-chica">Paso a paso</h2>
        <ol class="pasos">
          {#each e.pasos as p, i (i)}
            <li class="paso tono-{colores[i] || 'turquesa'}" class:hecho={i < e.paso} class:actual={i === e.paso}>
              <span class="bolita" aria-hidden="true">{#if i < e.paso}<svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>{:else}{i + 1}{/if}</span>
              <span class="paso-texto">
                <strong>{p[0]}</strong>
                {#if i === e.paso}<span class="tenue">Aquí vamos</span>{:else if i < e.paso}<span class="tenue">Listo</span>{/if}
              </span>
            </li>
          {/each}
        </ol>
      </section>

      {#if e.sesion}
        <section class="tarjeta fila tono-violeta">
          <span class="insignia" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></span>
          <div>
            <h2 class="h-chica">Sesión de fotos</h2>
            <p>{conMayuscula(fechaLarga(e.sesion))}{e.horaSesion ? `, ${e.horaSesion} hrs` : ""}</p>
          </div>
        </section>
      {/if}

      {#if e.dinero}
        <section class="tarjeta" aria-labelledby="t-pagos">
          <h2 id="t-pagos" class="h-chica">Tus pagos</h2>
          <dl class="cifras">
            <div><dt>Total</dt><dd>{dinero(e.dinero.total)}</dd></div>
            <div><dt>Pagado</dt><dd class="verde-texto">{dinero(e.dinero.pagado)}</dd></div>
            <div><dt>Falta</dt><dd class:rosa-texto={e.dinero.resta > 0}>{dinero(e.dinero.resta)}</dd></div>
          </dl>
          <div class="barra-avance" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={avance} aria-label="Pagado"><span style:width="{avance}%"></span></div>
          {#if e.dinero.resta <= 0}<p class="chip verde">Pagado por completo. ¡Gracias!</p>{/if}
          {#if e.dinero.pagos?.length}
            <ul class="lista-pagos">
              {#each e.dinero.pagos as p, i (i)}
                <li><span class="tenue">{p.f ? conMayuscula(fechaLarga(p.f, false)) : `Pago ${i + 1}`}</span><strong class="verde-texto">+{dinero(p.m)}</strong></li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}

      {#if e.incluye && (e.incluye.foto.length || e.incluye.video.length)}
        <section class="tarjeta" aria-labelledby="t-incluye">
          <h2 id="t-incluye" class="h-chica">Lo que incluye</h2>
          {#if e.incluye.foto.length}
            <p class="etiqueta turquesa-texto">Fotografía</p>
            <ul class="lista">{#each e.incluye.foto as t, i (i)}<li>{t}</li>{/each}</ul>
          {/if}
          {#if e.incluye.video.length}
            <p class="etiqueta violeta-texto">Video</p>
            <ul class="lista">{#each e.incluye.video as t, i (i)}<li>{t}</li>{/each}</ul>
          {/if}
        </section>
      {/if}

      {#if e.productos?.length}
        <section class="tarjeta" aria-labelledby="t-productos">
          <h2 id="t-productos" class="h-chica">Lo que pediste</h2>
          <ul class="lista productos">{#each e.productos as p, i (i)}<li><span class="cant">{p.c}</span>{p.d}</li>{/each}</ul>
        </section>
      {/if}

      {#if e.tel}
        <section class="contacto">
          <a class="boton verde" href="https://wa.me/{telefono}?text={encodeURIComponent(mensaje)}" target="_blank" rel="noopener noreferrer">Escríbenos por WhatsApp</a>
          <a class="boton claro" href="tel:{e.tel}">Llamar</a>
        </section>
      {/if}

      <p class="pie tenue">{e.act ? `Actualizado ${hace(e.act)}. ` : ""}Esta página se actualiza sola.<br />{e.negocio}</p>
    {/if}
  </main>
</div>

<style>
  :global(body) { background: var(--color-paper); }
  .pagina { min-height: 100dvh; display: grid; grid-template-rows: auto 1fr; }
  .barra { display: flex; justify-content: center; padding: var(--space-sm) var(--space-md); background: #ffffff; border-bottom: 1px solid var(--color-line); }
  .barra img { width: 138px; height: auto; }
  .contenido { width: min(100%, 34rem); margin: 0 auto; padding: var(--space-lg) var(--space-md) var(--space-2xl); display: grid; gap: var(--space-md); align-content: start; }

  .tarjeta { background: #ffffff; border: 1px solid var(--color-line); border-radius: 16px; box-shadow: 0 1px 2px #0d1a2c0d, 0 2px 6px #0d1a2c0a; padding: var(--space-lg); display: grid; gap: var(--space-sm); }
  .centro { justify-items: center; text-align: center; padding: var(--space-xl) var(--space-lg); }
  .tenue { color: var(--color-ink-2); }
  h1 { font-size: clamp(1.6rem, 6vw, 2rem); letter-spacing: -0.01em; line-height: 1.1; }
  h2 { font-size: 1.45rem; line-height: 1.2; }
  .h-chica { font-size: 1.05rem; }
  p { margin: 0; }
  .eyebrow { font-size: var(--text-sm); font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-ink-2); }
  .saludo { display: grid; gap: var(--space-2xs); padding: 0 var(--space-2xs); }

  /* Colores por etapa (mismos del panel) */
  .tono-gris { --t: var(--gris); --tf: var(--gris-fuerte); --ts: var(--gris-suave); }
  .tono-ambar { --t: var(--ambar); --tf: var(--ambar-fuerte); --ts: var(--ambar-suave); }
  .tono-violeta { --t: var(--violeta); --tf: var(--violeta-fuerte); --ts: var(--violeta-suave); }
  .tono-azul { --t: var(--azul); --tf: var(--azul-fuerte); --ts: var(--azul-suave); }
  .tono-verde { --t: var(--verde); --tf: var(--verde-fuerte); --ts: var(--verde-suave); }
  .tono-turquesa { --t: var(--turquesa); --tf: var(--turquesa-fuerte); --ts: var(--turquesa-suave); }

  .ahora { background: linear-gradient(160deg, var(--ts) 0%, #ffffff 70%); border-color: var(--ts); border-left: 6px solid var(--t); }
  .ahora h2 { color: var(--tf); font-size: 1.7rem; }
  .ahora .eyebrow { color: var(--tf); }

  .pasos { list-style: none; margin: 0; padding: 0; display: grid; }
  .paso { position: relative; display: flex; gap: var(--space-sm); align-items: center; padding: var(--space-2xs) 0; min-height: 44px; }
  .paso + .paso::before { content: ""; position: absolute; left: 15px; top: -12px; height: 24px; width: 2px; background: var(--color-line); }
  .paso.hecho + .paso::before, .paso.actual::before { background: var(--verde); }
  .bolita { position: relative; z-index: 1; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; flex-shrink: 0; border: 2px solid var(--color-rule); background: #ffffff; color: var(--color-muted); font-size: var(--text-sm); font-weight: 800; }
  .hecho .bolita { background: var(--verde); border-color: var(--verde); color: #ffffff; }
  .actual .bolita { background: var(--t); border-color: var(--t); color: var(--color-ink); box-shadow: 0 0 0 5px var(--ts); }
  .paso-texto { display: grid; gap: 0; line-height: 1.3; }
  .paso:not(.hecho):not(.actual) strong { color: var(--color-ink-2); font-weight: 600; }
  .paso-texto span { font-size: var(--text-xs); }
  .actual .paso-texto span { color: var(--tf); font-weight: 700; }

  .fila { display: flex; gap: var(--space-md); align-items: center; grid-template-columns: none; }
  .insignia { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; flex-shrink: 0; background: var(--ts); color: var(--tf); }

  .cifras { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0; }
  .cifras div { display: grid; gap: 2px; }
  .cifras div + div { padding-left: var(--space-sm); border-left: 1px solid var(--color-line); }
  .cifras dt { font-size: var(--text-sm); color: var(--color-ink-2); font-weight: 600; }
  .cifras dd { margin: 0; font-size: 1.25rem; font-weight: 800; font-variant-numeric: tabular-nums; }
  .barra-avance { height: 10px; border-radius: 99px; background: var(--color-paper-2); overflow: hidden; }
  .barra-avance span { display: block; height: 100%; border-radius: 99px; background: var(--verde); }
  .lista-pagos { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2xs); font-size: var(--text-sm); }
  .lista-pagos li { display: flex; justify-content: space-between; gap: var(--space-sm); padding: var(--space-2xs) var(--space-sm); border-radius: 10px; background: var(--color-paper); font-variant-numeric: tabular-nums; }
  .verde-texto { color: var(--verde-fuerte); }
  .rosa-texto { color: var(--rosa-fuerte); }
  .turquesa-texto { color: var(--turquesa-fuerte); }
  .violeta-texto { color: var(--violeta-fuerte); }
  .etiqueta { font-size: var(--text-sm); font-weight: 800; margin-top: var(--space-2xs); }
  .lista { margin: 0; padding-left: 1.2rem; display: grid; gap: var(--space-3xs); }
  .productos { list-style: none; padding: 0; }
  .productos li { display: flex; gap: var(--space-sm); align-items: baseline; }
  .cant { min-width: 2.2rem; padding: 0 var(--space-2xs); border-radius: 8px; background: var(--naranja-suave); color: var(--naranja-fuerte); font-weight: 800; text-align: center; font-variant-numeric: tabular-nums; }
  .chip { justify-self: start; display: inline-flex; padding: 2px 10px; border-radius: 99px; font-size: var(--text-sm); font-weight: 700; }
  .chip.verde { background: var(--verde-suave); color: var(--verde-fuerte); }

  .contacto { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-xs); }
  .boton { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 var(--space-lg); border: 0; border-radius: 12px; background: var(--turquesa); color: var(--color-ink); font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; }
  .boton.verde { background: var(--verde); color: #052e16; }
  .boton.claro { background: #ffffff; border: 1px solid var(--color-borde); color: var(--color-ink); }
  .boton:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 2px; }
  .pie { text-align: center; font-size: var(--text-xs); line-height: 1.6; }

  .girando { width: 32px; height: 32px; border-radius: 50%; border: 3px solid var(--color-paper-3); border-top-color: var(--turquesa); animation: girar 0.9s linear infinite; }
  @keyframes girar { to { transform: rotate(360deg); } }
  .aparece { animation: aparecer 0.35s ease-out both; }
  @keyframes aparecer { from { opacity: 0; transform: translateY(6px); } }
  @media (prefers-reduced-motion: reduce) { .aparece, .girando { animation: none; } }
</style>
