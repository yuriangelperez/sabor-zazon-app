// Costos del local (migración 0014).

export type TipoRegistroCosto = 'compra' | 'costo' | 'preparacion' | 'conteo';

export interface DetalleCosto {
  id: string; // un insumo ("carne") o una preparación ("prep-picado")
  cantidad: number;
  monto?: number; // compra y costo: lo que se pagó por esa cantidad
  aproximado?: boolean; // el monto salió de repartir el total de la compra
  /** Como se escribió, si no fue en la unidad de la cosa: 3 cabezas de 50 gramos. */
  escrito?: { cantidad: number; medida: string; pesa?: number };
}

export interface RegistroCosto {
  id: number;
  tipo: TipoRegistroCosto;
  lugar: string | null;
  prepara: string | null;
  salio: number | null;
  detalle: DetalleCosto[];
  mueveStock: boolean;
  creadoEn: string;
}

export type NuevoRegistroCosto = Pick<RegistroCosto, 'tipo' | 'detalle'> &
  Partial<Pick<RegistroCosto, 'lugar' | 'prepara' | 'salio' | 'mueveStock'>>;

export type UnidadInsumo = 'kg' | 'litros' | 'unid.' | 'rollos';

export interface InsumoPropio {
  id: string;
  nombre: string;
  unidad: UnidadInsumo;
}

export interface AjustesCostos {
  gastosFijos: number; // por mes
  ventasMes: number | null; // null: se calcula con los pedidos
  comision: number; // % que se queda PedidosYa
  ganancia: number; // % que se quiere ganar
}

export interface DatosCostos {
  registros: RegistroCosto[]; // del más viejo al más nuevo
  insumos: InsumoPropio[];
  ajustes: AjustesCostos;
  preciosPedidosYa: Record<string, number>;
}

export interface VentasCanal {
  pedidos: number;
  vendido: number;
  neto: number; // sin lo que se queda PedidosYa
  productos: Record<string, number>;
  opciones: Record<string, number>; // rellenos elegidos en los combos
  tequenos: number; // de regalo
  salsas: number;
  arepas: number; // incluidas en productos que no están en el menú
  sinCosto: string[]; // nombres que no se sabe qué son
}

export interface VentasParaCostos {
  pagina: VentasCanal;
  pedidosYa: VentasCanal;
}
