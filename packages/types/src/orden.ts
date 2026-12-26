import type { ImagenProducto } from './producto';

export interface OpcionElegida {
  grupoId: string;
  grupoNombre: string;
  opcionId: string;
  nombre: string;
  cantidad: number;
  precioAdicional: number; // por unidad de la opción
}

export interface ItemCarrito {
  key: string; // productoId + opciones elegidas: mismo producto con distintas opciones = ítems distintos
  productoId: string;
  nombre: string;
  imagen: ImagenProducto;
  precioUnitario: number; // precio con descuento + adicionales de las opciones
  cantidad: number;
  opcionesElegidas: OpcionElegida[];
  acompañamientos?: string[];
  observaciones?: string;
}

export type MetodoEntrega = 'delivery' | 'retiro_local';

export type MetodoPago =
  | 'tarjeta'
  | 'billetera_virtual_checkout'
  | 'billetera_virtual_alias'
  | 'efectivo';

// Pago online (Mercado Pago). 'no_aplica': efectivo o transferencia.
// Un pedido con pago 'pendiente' o 'rechazado' no le aparece a recepción.
export type PagoEstado = 'no_aplica' | 'pendiente' | 'aprobado' | 'rechazado' | 'reembolsado';

// Transferencia: el cliente avisa que la hizo y el local confirma que llegó.
// null: el pedido no se paga así (o es de antes de la migración 0008).
export type EstadoTransferencia = 'pendiente' | 'avisada' | 'no_llego' | 'confirmada';

// Métodos que se cobran con Mercado Pago (Checkout Pro).
export const METODOS_MERCADO_PAGO: MetodoPago[] = ['tarjeta', 'billetera_virtual_checkout'];

// Pagos con los que recepción ve el pedido.
export const PAGOS_VISIBLES: PagoEstado[] = ['no_aplica', 'aprobado', 'reembolsado'];

export type EstadoPedido =
  | 'por_aceptar'
  | 'en_preparacion'
  | 'listo'
  | 'entregado'
  | 'cancelado'
  | 'rechazado';

// Estados que siguen en curso (se ven en el tablero de recepción).
export const ESTADOS_ACTIVOS: EstadoPedido[] = ['por_aceptar', 'en_preparacion', 'listo'];

export interface ItemPedido {
  id: number;
  productoId: string | null;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  opciones: OpcionElegida[];
  acompañamientos: string[];
}

export interface Pedido {
  id: string;
  numero: number;
  estado: EstadoPedido;
  clienteId: string | null; // pidió desde la app con su cuenta
  nombreCliente: string;
  celularCliente: string;
  metodoEntrega: MetodoEntrega;
  zonaEnvioId: string | null; // solo pedidos de antes del envío por km
  direccionEntrega: string | null; // lo que escribió el cliente (+ piso, depto)
  direccionMapa: string | null; // dónde quedó el punto en el mapa
  ubicacionMarcada: boolean; // el cliente movió el pin a mano
  distanciaEnvioKm: number | null;
  entregaUbicacion: { lat: number; lng: number } | null;
  costoEnvio: number;
  metodoPago: MetodoPago;
  pagoEstado: PagoEstado;
  transferencia: EstadoTransferencia | null;
  subtotal: number;
  recargo: number;
  descuento: number;
  propina: number;
  total: number;
  observaciones: string | null;
  creadoEn: string; // ISO
  aceptadoEn: string | null;
  listoEn: string | null;
  entregadoEn: string | null;
  canceladoEn: string | null;
  canceladoPorCliente: boolean;
  devolver: number; // lo que hay que devolverle al cliente que canceló
  items: ItemPedido[];
}

// Lo que manda el checkout. Los precios NO viajan: la base de datos los
// recalcula a partir de los productos para que nadie pueda alterarlos.
export interface NuevoPedido {
  nombreCliente: string;
  celularCliente: string;
  metodoEntrega: MetodoEntrega;
  cotizacionEnvioId?: string; // delivery: la dirección y la distancia salen de acá
  detalleDireccion?: string; // piso, depto, timbre (no se busca en el mapa)
  metodoPago: MetodoPago;
  propinaPorcentaje?: number; // 0, 5, 10 o 15
  cuponId?: string;
  observaciones?: string;
  terminosAceptados: boolean;
  items: { productoId: string; cantidad: number; opciones: { grupoId: string; opcionId: string; cantidad: number }[] }[];
}

export interface PedidoCreado {
  id: string;
  numero: number;
  codigoSeguimiento: string;
  total: number;
}

export interface Cupon {
  codigo: string;
  tipoDescuento: 'porcentaje' | 'monto_fijo';
  valor: number;
  fechaVencimiento: string; // ISO
  limiteUsos: number;
  usosActuales: number;
}
