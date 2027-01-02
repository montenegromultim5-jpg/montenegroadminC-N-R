// Borrador del contrato que se está escribiendo: se guarda solo en este dispositivo (no sube a la nube
// ni cuenta como contrato) para recuperarlo si la app se cierra sin querer.
import type { Punto } from "../dominio/puntos";
import type { Evento } from "../dominio/tipos";

const LLAVE = "montenegro_borrador_contrato";
const VIGENCIA = 30 * 24 * 60 * 60 * 1000;

export interface BorradorContrato {
  /** id del contrato que se editaba, o "nuevo" */
  id: string;
  b: Evento;
  puntos: Punto[];
  anticipo: string;
  cuando: number;
}

export function leerBorrador(id: string): BorradorContrato | null {
  try {
    const d = JSON.parse(localStorage.getItem(LLAVE) || "null") as BorradorContrato | null;
    if (!d || d.id !== id || !d.b) return null;
    if (Date.now() - (d.cuando || 0) > VIGENCIA) {
      localStorage.removeItem(LLAVE);
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

export function guardarBorrador(d: BorradorContrato): void {
  try {
    localStorage.setItem(LLAVE, JSON.stringify(d));
  } catch {
    /* sin espacio: no pasa nada, solo no hay borrador */
  }
}

export function borrarBorrador(id: string): void {
  try {
    const d = JSON.parse(localStorage.getItem(LLAVE) || "null") as BorradorContrato | null;
    if (d && d.id === id) localStorage.removeItem(LLAVE);
  } catch {
    /* nada */
  }
}
