// Página pública de estatus (estatus/index.html): la abre el cliente al escanear el QR de su nota o contrato.
// Es aparte del panel: no carga datos del negocio, solo lee "estatus/<código>" de la base.
import "../estilos/tokens.css";
import "../estilos/base.css";
import "../estilos/fuente.css";
import { mount } from "svelte";
import Estatus from "./Estatus.svelte";

const destino = document.getElementById("estatus");
if (destino) mount(Estatus, { target: destino });
