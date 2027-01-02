// Puente con la app Android (Capacitor). En el navegador normal nada de esto se activa.
// Usa el plugin nativo "Montenegro" (app/android/.../MontenegroPlugin.java).

interface CapacitorMin {
  isNativePlatform?: () => boolean;
  nativePromise?: (plugin: string, metodo: string, datos?: unknown) => Promise<unknown>;
}

const cap = (): CapacitorMin | undefined => (window as unknown as { Capacitor?: CapacitorMin }).Capacitor;

export const ES_APP: boolean = (() => {
  const c = cap();
  return Boolean(c && typeof c.isNativePlatform === "function" && c.isNativePlatform());
})();

export function llamar<T = unknown>(metodo: string, datos: Record<string, unknown> = {}): Promise<T> {
  const c = cap();
  if (c && typeof c.nativePromise === "function") return c.nativePromise("Montenegro", metodo, datos) as Promise<T>;
  return Promise.reject(new Error("Función del teléfono no disponible"));
}

/** Abre WhatsApp, Maps o Calendar: en la app con su propia aplicación, en el navegador en otra pestaña. */
export function abrirExterno(url: string): void {
  if (!url) return;
  if (ES_APP) {
    llamar("openExternal", { url }).catch(() => window.open(url, "_blank", "noopener"));
  } else {
    window.open(url, "_blank", "noopener");
  }
}

/** Guarda un archivo: en la app va a Descargas/Montenegro y ofrece compartir; en el navegador se descarga. */
export async function guardarArchivo(nombre: string, blob: Blob): Promise<void> {
  if (ES_APP) {
    const base64 = await new Promise<string>((ok, mal) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1] || "");
      r.onerror = () => mal(r.error);
      r.readAsDataURL(blob);
    });
    await llamar("saveFile", { filename: nombre, data: base64, mime: blob.type || "application/octet-stream" });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function imprimirPagina(titulo: string): void {
  if (ES_APP) llamar("print", { title: titulo }).catch(() => window.print());
  else window.print();
}

export function colorBarras(color: string): void {
  if (ES_APP) llamar("setBarColor", { color }).catch(() => {});
}

// ---------- Avisos del sistema ----------

export async function permisoAvisos(): Promise<"granted" | "denied" | "default"> {
  if (ES_APP) {
    try {
      const r = await llamar<{ permission: "granted" | "default" }>("checkNotifications");
      return r.permission;
    } catch {
      return "default";
    }
  }
  return typeof Notification !== "undefined" ? Notification.permission : "denied";
}

export async function pedirPermisoAvisos(): Promise<"granted" | "denied" | "default"> {
  if (ES_APP) {
    try {
      const r = await llamar<{ permission: "granted" | "default" }>("requestNotifications");
      return r.permission;
    } catch {
      return "default";
    }
  }
  if (typeof Notification === "undefined") return "denied";
  return Notification.requestPermission();
}

export function avisoSistema(titulo: string, cuerpo: string): void {
  if (ES_APP) {
    llamar("notify", { title: titulo, body: cuerpo }).catch(() => {});
  } else if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(titulo, { body: cuerpo });
    } catch {
      /* algunos navegadores solo permiten avisos desde un service worker */
    }
  }
}

// ---------- Botón atrás de Android ----------
// MainActivity llama window.__appAtras(): true si la página lo manejó, false para minimizar la app.
type Manejador = () => boolean;
const pilaAtras: Manejador[] = [];

/** Registra algo que el botón atrás debe cerrar primero (un diálogo, un menú). Devuelve cómo quitarlo. */
export function alPresionarAtras(m: Manejador): () => void {
  pilaAtras.push(m);
  return () => {
    const i = pilaAtras.lastIndexOf(m);
    if (i >= 0) pilaAtras.splice(i, 1);
  };
}

(window as unknown as { __appAtras: () => boolean }).__appAtras = () => {
  for (let i = pilaAtras.length - 1; i >= 0; i--) if (pilaAtras[i]()) return true;
  const abierto = document.querySelector("dialog[open]") as HTMLDialogElement | null;
  if (abierto) {
    // La ventana puede negarse a cerrar (por ejemplo, para preguntar si se pierde lo escrito)
    const sigue = abierto.dispatchEvent(new Event("cancel", { cancelable: true }));
    if (sigue) abierto.close();
    return true;
  }
  if (location.hash && location.hash !== "#/" && location.hash !== "#") {
    history.back();
    return true;
  }
  return false;
};
