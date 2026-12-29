/*! html2pdf.js v0.14.0 | Copyright (c) Erik Koopmans | Released under the MIT License | https://github.com/eKoopmans/html2pdf.js */
// Generador de PDF que se publica aparte como vendor/html2pdf.bundle.min.js (junto a la página y dentro de la APK).
// Se arma aquí desde el código de html2pdf con jsPDF, DOMPurify y html2canvas al día, en lugar de usar
// el archivo ya armado del paquete (que trae versiones viejas con fallas conocidas).
import html2pdf from "html2pdf.js/src/index.js";

window.html2pdf = html2pdf;
