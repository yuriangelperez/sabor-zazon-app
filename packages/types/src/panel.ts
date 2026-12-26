import type { MetodoEntrega, MetodoPago } from './orden';

// Panel del local (migración 0011).

// Cómo se cuenta un relleno: carne y pollo por bolsa, queso y porotos por
// kilo, tequeños por unidad.
export type UnidadRelleno = 'bolsa' | 'kg' | 'unidad';

export interface RellenoLocal {
  id: string; // el mismo id del ingrediente
  nombre: string;
  unidad: UnidadRelleno;
  cantidad: number | null; // null: todavía no lo contaron
  avisarCon: number; // "queda poco" con esta cantidad o menos
  revisado: boolean; // false: los rendimientos son una estimación
  agotadoSolo: boolean; // se agotó por el conteo, no lo apagó una persona
}

// bolsa: cuántos salen de una. kg: gramos que lleva cada uno. unidad: cuántas trae.
export interface Rendimiento {
  rellenoId: string;
  productoId: string; // o el id de la opción en un combo
  valor: number;
}

// Lo que queda para vender, sin lo de los pedidos por aceptar. Un relleno que
// no figura no tiene límite.
export interface StockLocal {
  rellenos: { id: string; nombre: string; unidad: UnidadRelleno; cantidad: number }[];
  rendimientos: Rendimiento[];
}

export interface MovimientoRelleno {
  id: number;
  rellenoId: string;
  cambio: number;
  quedaron: number;
  pedidoNumero: number | null; // null: lo contó el local, o fue un pedido de PedidosYa
  pedidosYaNumero: string | null;
  costoId: number | null; // una compra o una preparación cargada en Costos
  creadoEn: string;
}

export interface NumerosTablero {
  ventas: number; // sin el envío ni la propina, como en Costos
  cobrado: number; // ventas + envíos + propinas
  envios: number;
  conEnvio: number; // pedidos que pagaron envío
  propinas: number;
  conPropina: number; // pedidos que dejaron propina
  pedidos: number;
  cancelados: number;
  serie: { clave: string; ventas: number; pedidos: number; propinas: number; envios: number }[]; // "20" (hora) o "2026-12-25"
  masVendidos: { nombre: string; cantidad: number }[];
  pagos: Partial<Record<MetodoPago, number>>;
  entregas: Partial<Record<MetodoEntrega, number>>;
}

export type PublicoPromocion = 'todos' | 'sin_pedir' | 'falta_uno';

export interface Promociones {
  publico: Record<PublicoPromocion, number>;
  enviadas: { titulo: string; texto: string; fecha: string; personas: number }[];
}

export interface AvisoAutomatico {
  id: string;
  nombre: string;
  dias: number | null; // solo los "te extrañamos"
  titulo: string;
  texto: string;
  activo: boolean;
}
