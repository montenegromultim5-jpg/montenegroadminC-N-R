import "./estilos/app.css";
import { mount } from "svelte";
import App from "./App.svelte";
import Impresion from "./impresion/Impresion.svelte";
import { almacen } from "./lib/datos/almacen.svelte";
import "./lib/app/puente";

almacen.cargar();
const destino = document.getElementById("app");
if (!destino) throw new Error("Falta #app");
mount(App, { target: destino });
const areaImpresion = document.getElementById("impresion");
if (areaImpresion) mount(Impresion, { target: areaImpresion });
// Conecta con la nube que ya estaba configurada (o la de siempre), sin bloquear la pantalla
setTimeout(() => almacen.iniciarNube(), 300);
