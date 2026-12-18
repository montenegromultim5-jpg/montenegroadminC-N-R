<script lang="ts">
  import { almacen } from "../../lib/datos/almacen.svelte";

  const guardar = () => almacen.guardar();
</script>

<p class="tenue">Aparecen en el membrete de los contratos, en las notas y en los mensajes de WhatsApp. Se guardan al escribir.</p>
<div class="rejilla-2">
  <div class="campo">
    <label for="aj-neg">Nombre del negocio</label>
    <input id="aj-neg" class="entrada" bind:value={almacen.estado.config.negocio} oninput={guardar} autocomplete="organization" />
    <span class="ayuda"></span>
  </div>
  <div class="campo">
    <label for="aj-rep">Representante</label>
    <input id="aj-rep" class="entrada" bind:value={almacen.estado.config.representante} oninput={guardar} autocomplete="name" />
    <span class="ayuda">Quien firma los contratos.</span>
  </div>
  <div class="campo">
    <label for="aj-dom">Domicilio</label>
    <input id="aj-dom" class="entrada" bind:value={almacen.estado.config.domicilio} oninput={guardar} autocomplete="street-address" />
    <span class="ayuda"></span>
  </div>
  <div class="campo">
    <label for="aj-con">Contacto</label>
    <input id="aj-con" class="entrada" bind:value={almacen.estado.config.contacto} oninput={guardar} />
    <span class="ayuda">Correo y teléfonos, tal como quieres que se impriman.</span>
  </div>
</div>
