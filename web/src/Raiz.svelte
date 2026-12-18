<script lang="ts">
  // Raíz: la pantalla de entrada o el panel, según la cuenta (ver lib/datos/acceso.svelte.ts).
  import App from "./App.svelte";
  import Entrar from "./pantallas/Entrar.svelte";
  import { acceso } from "./lib/datos/acceso.svelte";
</script>

{#if acceso.pantalla === "entrar"}
  <Entrar />
{:else}
  <App />
{/if}
