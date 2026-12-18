// Avisos flotantes: solo para errores, para "Deshacer" y para efectos que no se ven en pantalla.
export interface Aviso {
  id: number;
  texto: string;
  tipo: "info" | "error";
  accion?: { texto: string; hacer: () => void };
}

class Avisos {
  lista = $state<Aviso[]>([]);
  private n = 0;

  mostrar(texto: string, tipo: Aviso["tipo"] = "info", accion?: Aviso["accion"], ms = 5000): void {
    const id = ++this.n;
    this.lista = [...this.lista.slice(-2), { id, texto, tipo, accion }];
    setTimeout(() => this.quitar(id), accion ? Math.max(ms, 8000) : ms);
  }

  error(texto: string): void {
    this.mostrar(texto, "error", undefined, 7000);
  }

  /** Para borrados: se hace de inmediato y se ofrece deshacer. */
  conDeshacer(texto: string, deshacer: () => void): void {
    this.mostrar(texto, "info", { texto: "Deshacer", hacer: deshacer });
  }

  quitar(id: number): void {
    this.lista = this.lista.filter((a) => a.id !== id);
  }
}

export const avisos = new Avisos();
