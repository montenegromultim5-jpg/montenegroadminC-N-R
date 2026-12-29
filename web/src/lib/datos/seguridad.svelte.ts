// ¿La base de Firebase está abierta a cualquiera? Se revisa una vez por sesión (sin contraseña, como lo haría un extraño)
// para avisar en Inicio. Firebase manda correos de "reglas inseguras" justamente en ese caso.
import { almacen } from "./almacen.svelte";
import { baseProtegida } from "./cuenta";

class Seguridad {
  /** true = cualquiera con la dirección puede leer los datos */
  abierta = $state(false);
  private revisada = "";

  revisar(): void {
    const url = almacen.nube.url;
    // solo le importa al dueño (sin cuentas o administrador); los colaboradores no pueden cambiar las reglas
    if (!url || this.revisada === url || (almacen.cuenta && almacen.cuenta.rol !== "admin")) return;
    this.revisada = url;
    void baseProtegida(url).then((p) => {
      if (p !== null) this.abierta = !p;
    });
  }

  /** Lo que encontró el botón "Revisar" de Ajustes > Cuentas */
  marcar(protegida: boolean | null): void {
    if (protegida !== null) this.abierta = !protegida;
  }
}

export const seguridad = new Seguridad();
