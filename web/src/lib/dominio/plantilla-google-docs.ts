// Copiada sin cambios de la versión anterior (index.html v35) por scripts/extraer-de-version-anterior.mjs.
// Convierte los huecos ( ) de los contratos de Google Docs en etiquetas [cliente], [fecha_evento], etc.
import { CONTRATO_1_DEFAULT, CONTRATO_2_DEFAULT } from "./predeterminados";

export function convertirTextoGoogleDocEnPlantillaDinamica(textoRaw: string | undefined, numContrato = 1): string {
  if (!textoRaw || !textoRaw.trim()) {
    return numContrato === 1 ? CONTRATO_1_DEFAULT : CONTRATO_2_DEFAULT;
  }
  let t = textoRaw;

  if (numContrato === 1) {
    // 1. Previa cotización del día (   ) -> ( [fecha_cotizacion] )
    t = t.replace(/(cotizaci[oó]n\s+del\s+d[ií]a\s*)\([\s_\.]*\)/gi, "$1( [fecha_cotizacion] )");
    // 2. entre Montenegro Multimedia y (   ) -> ( [cliente] )
    t = t.replace(/(entre\s+Montenegro\s+Multimedia\s+y\s*)\([\s_\.]*\)/gi, "$1( [cliente] )");
    // 3. social el día (   ) -> ( [fecha_evento] )
    t = t.replace(/(el\s+d[ií]a\s*)\([\s_\.]*\)/gi, "$1( [fecha_evento] )");
    // 4. en (   ) -> ( [lugar] )
    t = t.replace(/(\ben\s*)\([\s_\.]*\)/gi, "$1( [lugar] )");
    // 5. ceremonia (   ) -> ( [horario_ceremonia] )
    t = t.replace(/(ceremonia\s*)\([\s_\.]*\)/gi, "$1( [horario_ceremonia] )");
    // 6. recepción (   ) -> ( [horario_recepcion] ).
    t = t.replace(/(recepci[oó]n\s*)\([\s_\.]*\)/gi, "$1( [horario_recepcion] ).");
    if (!t.includes("[bloques_horario]")) {
      t = t.replace(/(recepci[oó]n\s*\(\s*\[horario_recepcion\]\s*\)\.?)/i, "$1\n\nDesglose de Horarios / Bloques estipulados ([horas_totales] horas totales):\n[bloques_horario]\n");
    }
    // 7. Descripción del Servicio:¨   ” -> [descripcion_servicio]
    if (!t.includes("[descripcion_servicio]")) {
      t = t.replace(/Descripci[oó]n\s+del\s+Servicio\s*:?\s*[¨"“”'\s_\.]*/i, "Descripción del Servicio ([paquete]):\n[descripcion_servicio]\n");
    }
    // 8. es de $( .   ) -> $( [total] MXN )
    t = t.replace(/(es\s+de\s*\$\s*)\([\s_\.]*\)/gi, "$1( [total] MXN )");
    // 9. anticipo del $ ( ) -> $ ( [anticipo] MXN )
    t = t.replace(/(anticipo\s+del?\s*\$\s*)\([\s_\.]*\)/gi, "$1( [anticipo] MXN )");
    // 10. cantidad de $ ( ) -> $ ( [saldo] MXN )
    t = t.replace(/(cantidad\s+de\s*\$\s*)\([\s_\.]*\)/gi, "$1( [saldo] MXN )");
    // 11. Convertir firmas (de Google Docs o plantilla anterior con guiones bajos) al bloque centrado [firmas_contrato_1]
    t = t.replace(/_{5,}[ \t]+_{5,}[\s\S]*?EL\s+CLIENTE(?:\s*\r?\n\s*Montenegro\s+Multimedia\s*\|[^\n]*)?/gi, "[firmas_contrato_1]");
    t = t.replace(/(?:Montenegro\s+Multimedia\s*\r?\n\s*)?Gilberto\s+Montenegro\s+Ruiz\s*\([\s_\.]*\)(?:\s*\r?\n\s*Montenegro\s+Multimedia\s*\|[^\n]*)?/gi, "[firmas_contrato_1]");
    if (!t.includes("[firmas_contrato_1]")) {
      t = t.trim() + "\n[firmas_contrato_1]";
    }

    if (!t.includes("[cliente]") || !t.includes("[descripcion_servicio]")) {
      return CONTRATO_1_DEFAULT;
    }
    return t;
  } else {
    // Contrato 2
    t = t.replace(/Fecha\s*:\s*\[[\s_\.]*\]/gi, "Fecha: [ [fecha_cotizacion] ]");
    if (!t.includes("[cliente]")) {
      t = t.replace(/DATOS\s+DEL\s+CLIENTE\s+Y\s+DEL\s+EVENTO[\s\S]*?(?=\r?\n\s*(?:1\.|\d+\.|HORAS\s+DE\s+SERVICIO))/i,
        "DATOS DEL CLIENTE Y DEL EVENTO\n• Nombre del cliente: [cliente]     |     Teléfono del cliente: [telefono]\n• Dirección de la ceremonia religiosa: [direccion_ceremonia]\n• Dirección del salón o lugar del evento: [direccion_recepcion] ([lugar], Edo. Méx.)\n• Fecha del evento: [fecha_evento]     |     Teléfono del cliente 2: [telefono2]\n• Hora de inicio del evento ([horas_totales] horas totales):\n[bloques_horario]\n");
    }
    t = t.replace(/cubre\s+un\s+total\s+de\s+horas\s+estipuladas\s+en\s+el\s+paquete\s+de\s+trabajo/gi,
      "cubre un total de [horas_totales] horas estipuladas en el paquete de trabajo ([paquete])");
    t = t.replace(/50%\s+de\s+anticipo\s+del\s+costo\s+total\s+del\s+servicio\./gi,
      "50% de anticipo del costo total del servicio ($[total] MXN — Anticipo registrado: $[anticipo] MXN).");
    t = t.replace(/El\s+50%\s+restante\s+del\s+pago\s+se\s+liquidar[aá]/gi,
      "El 50% restante del pago ($[saldo] MXN) se liquidará");
    t = t.replace(/Despu[eé]s\s+de\s+G0\s+d[ií]as/gi, "Después de 60 días");
    t = t.replace(/\r?\n\s*\|?\s*\*?\*?Fecha\s+de\s+pago[\s\S]*$/i, "");
    if (!t.includes("[descripcion_servicio]")) {
      t = t.trim() + "\n[descripcion_servicio]";
    }
    if (!t.includes("[cliente]")) {
      return CONTRATO_2_DEFAULT;
    }
    return t;
  }
}
