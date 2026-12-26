// Pedidos de PedidosYa, cargados desde su informe (migración 0013).

export interface UsoPedidosYa {
  nombre: string; // normalizado: "arepa catira" o "combo caracas > pollo"
  cantidad: number;
}

export interface PedidoInformePedidosYa {
  numero: string;
  fecha: string; // "2026-12-20 10:44", hora de Argentina
  estado: string;
  cancelado: boolean;
  preparado: boolean; // se llegó a cocinar: usa rellenos
  vendido: number;
  comision: number;
  pagoEnLinea: number;
  cargoPlus: number;
  impuestos: number;
  neto: number; // lo que deposita PedidosYa
  articulos: string;
  usos: UsoPedidosYa[];
}

export interface ResultadoImportacion {
  nuevos: number;
  yaEstaban: number;
  descontado: Record<string, number>; // por relleno
  yaContados: number; // pedidos anteriores al último conteo: no descuentan
}

export interface NumerosPedidosYa {
  pedidos: number;
  cancelados: number;
  vendido: number;
  comision: number;
  pagoEnLinea: number;
  cargoPlus: number;
  impuestos: number;
  neto: number;
  ultimo: string | null; // fecha del pedido más nuevo que se cargó
  lista: {
    numero: string;
    fecha: string;
    estado: string;
    cancelado: boolean;
    vendido: number;
    neto: number;
    articulos: string;
  }[];
}
