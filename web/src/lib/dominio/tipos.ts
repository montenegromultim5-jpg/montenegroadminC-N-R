// Modelo de datos. Es EL MISMO formato que guarda la versión anterior del panel
// (localStorage "montenegro_multimedia_v5" y Firebase "montenegro_suite"), para que las dos
// versiones lean y escriban los mismos datos. Solo se agregan campos opcionales nuevos.
// Cada registro conserva cualquier campo que no conozcamos (índice [clave: string]).

export type EstadoMaterial = "pendiente" | "proceso" | "seleccion" | "listo" | "entregado";
export type EstadoNota = "pendiente" | "proceso" | "listo" | "entregado";
export type Prioridad = "normal" | "alta";
export type ModoHorario = "bloques" | "vacio" | "pendiente";
export type CategoriaPunto = "FOTO" | "VIDEO";
export type TipoInsumo = "FOTO" | "MARCO" | "BASICO" | "EMPLEADO";

interface ConExtras {
  [clave: string]: unknown;
}

export interface Abono extends ConExtras {
  id?: string;
  fecha: string;
  monto: number;
  nota?: string;
}

export interface Bloque extends ConExtras {
  nombre: string;
  inicio: string;
  fin: string;
}

/** Contrato o evento agendado. */
export interface Evento extends ConExtras {
  id: string;
  cliente: string;
  telefono: string;
  telefono2?: string;
  fechaCotizacion?: string;
  fecha: string;
  fechaSesion?: string;
  horaSesion?: string;
  lugarSesion?: string;
  lugar?: string;
  dirCeremonia?: string;
  dirRecepcion?: string;
  mapsUrl?: string;
  paqueteId?: string;
  paqueteNombre?: string;
  horasTotales?: number;
  detalles?: string;
  fotosSeleccionadas?: string;
  modoHorario?: ModoHorario;
  bloques?: Bloque[];
  horarioCeremonia?: string;
  horarioRecepcion?: string;
  bloquesTexto?: string;
  total: number;
  inversionPaquete?: number;
  inversionManualCero?: boolean;
  anticipo?: number;
  totalAbonado?: number;
  abonos?: Abono[];
  saldo?: number;
  estadoMaterial?: EstadoMaterial;
  /** Nuevo (2.4): día en que se marcó el material como listo; desde ahí corren los recargos por no liquidar */
  fechaListo?: string;
  fechaEntregado?: string;
  prioridad?: Prioridad;
  impreso?: boolean;
  equipo?: Record<string, number>;
  sancionesAplicadas?: number;
  marcadoNoPagado3M?: boolean;
  esEventoSinContrato?: boolean;
  /** Nuevo (v2.2): código del QR con el que el cliente ve el avance de su trabajo */
  codigoCliente?: string;
  /** Nuevo (v2): marca de tiempo de la última edición en este panel, para sincronizar sin pisar cambios. */
  _mod?: number;
}

export interface Sesion extends ConExtras {
  id: string;
  contratoId?: string;
  tipo: string;
  fecha: string;
  horaInicio?: string;
  horaFin?: string;
  cliente: string;
  telefono?: string;
  lugar?: string;
  mapsUrl?: string;
  notas?: string;
  _mod?: number;
}

export interface Renta extends ConExtras {
  id: string;
  cliente: string;
  telefono?: string;
  fecha: string;
  horaInicio?: string;
  horaFin?: string;
  total: number;
  extras?: string;
  notas?: string;
  equipo: Record<string, number>;
  preciosEquipo?: Record<string, number>;
  _mod?: number;
}

export interface PerfilRenta extends ConExtras {
  id: string;
  cliente: string;
  telefono?: string;
  horaInicio?: string;
  horaFin?: string;
  total?: number;
  extras?: string;
  notas?: string;
  equipo: Record<string, number>;
  preciosEquipo?: Record<string, number>;
}

export interface ItemNota extends ConExtras {
  cant: number;
  desc: string;
  precio: number;
  origenRentaEqId?: string;
  origenRentaExtra?: boolean;
}

export interface Nota extends ConExtras {
  id: string;
  rentaId?: string;
  folio: string;
  fecha: string;
  cliente: string;
  telefono?: string;
  direccion?: string;
  items: ItemNota[];
  subtotal: number;
  descuento?: number;
  motivoDescuento?: string;
  total: number;
  anticipo: number;
  saldo: number;
  notas?: string;
  estado?: EstadoNota;
  prioridad?: Prioridad;
  fechaEntregado?: string;
  /** Nuevo (v2.2): código del QR con el que el cliente ve el avance de su pedido */
  codigoCliente?: string;
  _mod?: number;
}

export interface Paquete extends ConExtras {
  id: string;
  nombre: string;
  horas: number;
  precio: number;
  inversion?: number;
  descripcion: string;
}

export interface ProductoNota extends ConExtras {
  id: string;
  nombre: string;
  precio: number;
}

export interface InsumoMaquila extends ConExtras {
  id: string;
  nombre: string;
  tipo: TipoInsumo;
  costo: number;
}

export interface ItemCalculadora extends ConExtras {
  cant: number;
  desc: string;
  costo: number;
}

export interface OrdenMaquila extends ConExtras {
  id: string;
  fecha: string;
  nombre: string;
  items: ItemCalculadora[];
  totalInversion: number;
  precioVenta: number;
  ganancia: number;
  estado?: string;
}

export interface Marco extends ConExtras {
  id: string;
  nombre: string;
  precio: number;
  foto: string;
}

export interface Equipo extends ConExtras {
  id: string;
  nombre: string;
  total: number;
}

export interface AbonoDeuda extends ConExtras {
  id: string;
  fecha: string;
  monto: number;
  nota?: string;
}

export interface Deuda extends ConExtras {
  id: string;
  concepto: string;
  fecha: string;
  monto: number;
  nota?: string;
  creado?: string;
  abonos: AbonoDeuda[];
}

export interface Deudor extends ConExtras {
  id: string;
  nombre: string;
  telefono?: string;
  creado?: string;
  deudas: Deuda[];
  _mod?: number;
}

export interface Config extends ConExtras {
  negocio: string;
  representante: string;
  domicilio: string;
  contacto: string;
  gdocUrl1: string;
  gdocUrl2: string;
  plantilla1: string;
  plantilla2: string;
  diasAlertaNota: number;
  diasAlertaContrato: number;
  inversionBasePaquete: number;
  siguienteFolio?: number;
  papelImpresoraNota?: "4x6" | "letter";
  firebaseRawInput?: string;
  /** Nuevo (v2.2): QR en notas y contratos para que el cliente vea el avance (por omisión, sí) */
  portalClientes?: boolean;
  /** Mostrar al cliente cuánto lleva pagado y cuánto falta (por omisión, sí) */
  portalSaldo?: boolean;
  /** Dirección de la página de estatus (si no se pone, la de GitHub Pages) */
  paginaEstatus?: string;
}

export interface Estado extends ConExtras {
  config: Config;
  paquetes: Paquete[];
  productosRemision: ProductoNota[];
  catalogoMaquila: InsumoMaquila[];
  calculadoraMaquilaItems: ItemCalculadora[];
  ordenesMaquila: OrdenMaquila[];
  marcosCatalogo: Marco[];
  inventario: Equipo[];
  perfilesClientesRenta: PerfilRenta[];
  sesiones: Sesion[];
  eventos: Evento[];
  rentas: Renta[];
  notasGuardadas: Nota[];
  remisionItems: ItemNota[];
  deudores: Deudor[];
  updatedAt?: number;
}

/** Colecciones de registros con `id` (se sincronizan registro por registro). */
export const COLECCIONES_CON_ID = [
  "eventos",
  "sesiones",
  "rentas",
  "notasGuardadas",
  "deudores",
  "paquetes",
  "productosRemision",
  "catalogoMaquila",
  "ordenesMaquila",
  "marcosCatalogo",
  "inventario",
  "perfilesClientesRenta",
] as const;

export type ColeccionConId = (typeof COLECCIONES_CON_ID)[number];
