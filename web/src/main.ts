import "./estilos/app.css";
import { mount } from "svelte";
import Raiz from "./Raiz.svelte";
import Impresion from "./impresion/Impresion.svelte";
import { arrancar } from "./lib/datos/acceso.svelte";
import "./lib/app/puente";

// Decide de quién son los datos y si hay que entrar con cuenta; después dibuja la pantalla
arrancar();
const destino = document.getElementById("app");
if (!destino) throw new Error("Falta #app");
mount(Raiz, { target: destino });
const areaImpresion = document.getElementById("impresion");
if (areaImpresion) mount(Impresion, { target: areaImpresion });
