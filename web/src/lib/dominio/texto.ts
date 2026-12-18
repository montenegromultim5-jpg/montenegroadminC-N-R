let contador = 0;

/** Identificador con el mismo estilo que la versión anterior ("ev_1733...") y sin choques. */
export function nuevoId(prefijo: string): string {
  contador = (contador + 1) % 1000;
  return `${prefijo}_${Date.now().toString(36)}${contador.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Minúsculas sin acentos ni espacios dobles, para buscar y comparar nombres. */
export function normalizar(t: unknown): string {
  return String(t ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");
}

export function primerNombre(n: string | undefined): string {
  return String(n || "").trim().split(/\s+/)[0] || "";
}

export function iniciales(n: string | undefined): string {
  return (
    String(n || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x.charAt(0))
      .join("")
      .toUpperCase() || "?"
  );
}

/** Teléfono de 10 dígitos de México => "52" + número, para WhatsApp. */
export function telefonoWhatsApp(tel: string | undefined): string {
  const d = String(tel || "").replace(/\D/g, "");
  return d.length === 10 ? "52" + d : d;
}

export function enlaceWhatsApp(tel: string | undefined, mensaje: string): string {
  const t = telefonoWhatsApp(tel);
  return `https://wa.me/${t.length >= 10 ? t : ""}?text=${encodeURIComponent(mensaje)}`;
}

/** Primera letra en minúscula si es una palabra común ("Renta de equipo" -> "renta de equipo"). */
export function enFrase(c: string): string {
  const t = String(c || "").trim();
  return /^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}

export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}
