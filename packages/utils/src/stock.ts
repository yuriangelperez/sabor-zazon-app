import type { ItemCarrito, OpcionElegida, Producto, StockLocal } from '@sabor/types';

import { usoDelPedido } from './rellenos';

// Límite del carrito según los rellenos que quedan. La base lo vuelve a
// controlar al confirmar (saborsazon.crear_pedido, 0018_limite_por_stock.sql).

/** Lo máximo de un mismo producto, haya el stock que haya. */
export const MAXIMO_POR_PRODUCTO = 50;
// El mismo margen que usa la base para el redondeo a tres decimales.
const MARGEN = 0.002;

type ItemConStock = Pick<ItemCarrito, 'productoId' | 'nombre' | 'cantidad' | 'opcionesElegidas' | 'acompañamientos'>;

/** Un producto con lo elegido, como si ya estuviera en el carrito. */
export function comoItem(producto: Producto, opciones: OpcionElegida[], cantidad = 1): ItemConStock {
  return { productoId: producto.id, nombre: producto.nombre, cantidad, opcionesElegidas: opciones, acompañamientos: producto.acompañamientos };
}

function uso(items: ItemConStock[], stock: StockLocal): Record<string, number> {
  return usoDelPedido(
    items.map((i) => ({ ...i, opciones: i.opcionesElegidas, acompañamientos: i.acompañamientos ?? [] })),
    stock.rellenos,
    stock.rendimientos
  );
}

/** Cuántos más de este ítem entran, además de lo que ya hay en el carrito. Sin stock conocido no hay límite. */
export function cuantosMas(item: ItemConStock, carrito: ItemConStock[], stock: StockLocal | null): number {
  if (!stock) return MAXIMO_POR_PRODUCTO;
  const deUno = uso([{ ...item, cantidad: 1 }], stock);
  const usado = uso(carrito, stock);
  return stock.rellenos.reduce((max, r) => {
    if (!deUno[r.id]) return max;
    return Math.max(0, Math.min(max, Math.floor((r.cantidad + MARGEN - (usado[r.id] ?? 0)) / deUno[r.id] + 1e-9)));
  }, MAXIMO_POR_PRODUCTO);
}

/** Lo que no alcanza para todo el carrito, y qué productos lo llevan. */
export function faltaStock(carrito: ItemCarrito[], stock: StockLocal | null): { nombre: string; productos: string[] }[] {
  if (!stock) return [];
  const usado = uso(carrito, stock);
  return stock.rellenos
    .filter((r) => (usado[r.id] ?? 0) > r.cantidad + MARGEN)
    .map((r) => ({
      nombre: r.nombre.toLowerCase(),
      productos: [...new Set(carrito.filter((i) => uso([i], stock)[r.id]).map((i) => i.nombre))],
    }));
}
