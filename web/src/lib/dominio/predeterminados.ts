// Valores iniciales copiados de la versión anterior (ver scripts/extraer-de-version-anterior.mjs).
import datos from "./predeterminados.json";
import type { Bloque, Config, Equipo, Estado, InsumoMaquila, ItemCalculadora, Paquete, ProductoNota } from "./tipos";

export const GDOC_URL_1_DEFAULT: string = datos.GDOC_URL_1_DEFAULT;
export const GDOC_URL_2_DEFAULT: string = datos.GDOC_URL_2_DEFAULT;
export const CONTRATO_1_DEFAULT: string = datos.CONTRATO_1_DEFAULT;
export const CONTRATO_2_DEFAULT: string = datos.CONTRATO_2_DEFAULT;
export const PAQUETES_DEFAULT = datos.PAQUETES_DEFAULT as Paquete[];
export const PRODUCTOS_REMISION_DEFAULT = datos.PRODUCTOS_REMISION_DEFAULT as ProductoNota[];
export const COSTOS_MAQUILA_DEFAULT = datos.COSTOS_MAQUILA_DEFAULT as InsumoMaquila[];

/** Base de datos en la nube que la versión anterior usaba por defecto. */
export const FIREBASE_URL_DEFAULT = "https://moneteadmin-default-rtdb.firebaseio.com";

export const INVENTARIO_DEFAULT: Equipo[] = [
  { id: "eq1", nombre: "Cámara de Video", total: 2 },
  { id: "eq2", nombre: "Cámara de Fotografía", total: 2 },
  { id: "eq3", nombre: "Dron", total: 1 },
];

export const CALCULADORA_DEFAULT: ItemCalculadora[] = [
  { cant: 100, desc: "Fotografía impresa 4x6 (Maquila)", costo: 2.5 },
  { cant: 1, desc: "Ampliación + Marco 16x20 completo (Maquila)", costo: 420 },
  { cant: 1, desc: "Memoria USB 64GB (Costo proveedor)", costo: 95 },
  { cant: 1, desc: "Estuche para USB / Fotografías (Maquila)", costo: 140 },
];

export const BLOQUES_DEFAULT: Bloque[] = [
  { nombre: "Bloque 1 (Ceremonia / Misa)", inicio: "13:00", fin: "14:00" },
  { nombre: "Bloque 2 (Recepción / Salón)", inicio: "17:00", fin: "23:00" },
];

export function configInicial(): Config {
  return {
    negocio: "Montenegro Multimedia",
    representante: "Gilberto Montenegro Ruiz",
    domicilio: "Porfirio Díaz #280",
    contacto: "montenegromultimedia@gmail.com | Tel: 7131016388 y 7296990786",
    gdocUrl1: GDOC_URL_1_DEFAULT,
    gdocUrl2: GDOC_URL_2_DEFAULT,
    plantilla1: CONTRATO_1_DEFAULT,
    plantilla2: CONTRATO_2_DEFAULT,
    diasAlertaNota: 5,
    diasAlertaContrato: 12,
    inversionBasePaquete: 1000,
  };
}

const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export function estadoInicial(): Estado {
  return {
    config: configInicial(),
    paquetes: copia(PAQUETES_DEFAULT),
    productosRemision: copia(PRODUCTOS_REMISION_DEFAULT),
    catalogoMaquila: copia(COSTOS_MAQUILA_DEFAULT),
    calculadoraMaquilaItems: copia(CALCULADORA_DEFAULT),
    ordenesMaquila: [],
    marcosCatalogo: [],
    inventario: copia(INVENTARIO_DEFAULT),
    perfilesClientesRenta: [],
    sesiones: [],
    eventos: [],
    rentas: [],
    notasGuardadas: [],
    remisionItems: [{ cant: 50, desc: "Fotografía tamaño postal (4x6)", precio: 10 }],
    deudores: [],
  };
}
