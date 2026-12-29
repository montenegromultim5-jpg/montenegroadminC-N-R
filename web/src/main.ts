import "./estilos/app.css";
import { mount } from "svelte";
import Raiz from "./Raiz.svelte";
import Impresion from "./impresion/Impresion.svelte";
import { arrancar } from "./lib/datos/acceso.svelte";
import "./lib/app/puente";

// Si otra página mete el panel dentro de un marco (para engañarte y que toques botones sin ver), no se abre.
// GitHub Pages no deja mandar el encabezado que lo prohíbe, así que se revisa aquí.
if (window.top !== window.self) {
  document.body.textContent = "";
  const aviso = document.createElement("p");
  aviso.style.cssText = "font: 16px/1.5 system-ui, sans-serif; padding: 24px; max-width: 32rem";
  aviso.textContent = "Por seguridad, el panel no se abre dentro de otra página. Ábrelo directamente desde su dirección.";
  document.body.append(aviso);
  throw new Error("Panel dentro de un marco: no se abre");
}

// Decide de quién son los datos y si hay que entrar con cuenta; después dibuja la pantalla
arrancar();
const destino = document.getElementById("app");
if (!destino) throw new Error("Falta #app");
mount(Raiz, { target: destino });
const areaImpresion = document.getElementById("impresion");
if (areaImpresion) mount(Impresion, { target: areaImpresion });
