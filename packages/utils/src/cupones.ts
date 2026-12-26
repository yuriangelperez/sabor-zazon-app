import type { CuponSellos, ItemCarrito, TipoCupon } from '@sabor/types';

// Igual que `arepas_de_regalo()` en la base, que es la que decide.
const AREPAS_DE_REGALO = ['arepa-carne', 'arepa-pollo', 'arepa-queso', 'arepa-domino'];

export const TITULO_CUPON: Record<TipoCupon, string> = {
  arepa: 'Arepa gratis',
  tequenos: '6 tequeños gratis',
};

export interface EstadoCupon {
  sirve: boolean;
  descuento: number;
  motivo: string;
}

// Qué pasa si se usa el cupón con este carrito.
export function evaluarCupon(cupon: CuponSellos, items: ItemCarrito[]): EstadoCupon {
  if (cupon.tipo === 'tequenos') return { sirve: true, descuento: 0, motivo: 'Van con tu pedido.' };
  const descuento = Math.max(0, ...items.filter((i) => AREPAS_DE_REGALO.includes(i.productoId)).map((i) => i.precioUnitario));
  if (descuento === 0) {
    return { sirve: false, descuento: 0, motivo: 'Vale para una arepa de carne, pollo, queso, o porotos con queso.' };
  }
  if (items.reduce((suma, i) => suma + i.cantidad, 0) < 2) {
    return { sirve: false, descuento: 0, motivo: 'Sumá otro producto a tu pedido para poder usarlo.' };
  }
  return { sirve: true, descuento, motivo: 'Te descontamos una arepa.' };
}

// "Te faltan 3 sellos para tu arepa gratis"
export function textoFaltanSellos(sellos: number, total: number, premio: TipoCupon): string {
  const faltan = total - sellos;
  const regalo = premio === 'arepa' ? 'tu arepa gratis' : 'tus 6 tequeños gratis';
  return faltan === 1 ? `Te falta 1 sello para ${regalo}` : `Te faltan ${faltan} sellos para ${regalo}`;
}
