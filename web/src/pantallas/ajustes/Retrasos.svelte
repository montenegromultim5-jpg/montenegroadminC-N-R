<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";
  import { num } from "../../lib/dominio/dinero";

  function cambiar(campo: "diasAlertaContrato" | "diasAlertaNota", valor: string) {
    almacen.estado.config[campo] = Math.max(1, Math.round(num(valor)) || 1);
    almacen.guardar();
  }
</script>

<p class="tenue">Un trabajo que sigue “Por iniciar” o “En edición” después de estos días se marca como atrasado en Contratos, Notas e Inicio.</p>
<div class="rejilla-2">
  <div class="campo">
    <label for="aj-dc">Contratos: días después del evento</label>
    <input id="aj-dc" class="entrada num" type="number" inputmode="numeric" min="1" value={almacen.estado.config.diasAlertaContrato} onchange={(e) => cambiar("diasAlertaContrato", e.currentTarget.value)} />
    <span class="ayuda">Antes: 12 días.</span>
  </div>
  <div class="campo">
    <label for="aj-dn">Notas: días después de la fecha de la nota</label>
    <input id="aj-dn" class="entrada num" type="number" inputmode="numeric" min="1" value={almacen.estado.config.diasAlertaNota} onchange={(e) => cambiar("diasAlertaNota", e.currentTarget.value)} />
    <span class="ayuda">Antes: 5 días.</span>
  </div>
</div>
<p class="tenue pequeno">Los recargos por no liquidar (10% cada 30 días) empiezan a contar el día en que marcas el material como listo, y se manejan en cada contrato.</p>
