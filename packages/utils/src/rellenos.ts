import type { ItemPedido, RellenoLocal, Rendimiento, UnidadRelleno } from '@sabor/types';

// Cuentas de los rellenos. Son las mismas que hace la base al aceptar un
// pedido (saborsazon.consumo_pedido, 0011_panel_del_local.sql).

const TEQUENOS = 'queso-llanero';

export function numeroCorto(n: number, decimales = 1): string {
  const f = 10 ** decimales;
  return String(Math.round((n + 1e-9) * f) / f).replace('.', ',');
}

/** "12,5" → 12.5; null si no es un número. */
export function leerNumero(texto: string): number | null {
  const t = texto.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/** Solo el número: "13,5" bolsas, "3,45" kg, "96" tequeños. */
export function cantidadCorta(unidad: UnidadRelleno, n: number): string {
  return numeroCorto(n, unidad === 'kg' ? 2 : unidad === 'bolsa' ? 1 : 0);
}

export function nombreUnidad(unidad: UnidadRelleno, n: number): string {
  if (unidad === 'kg') return 'kg';
  const uno = cantidadCorta(unidad, n) === '1';
  return unidad === 'bolsa' ? (uno ? 'bolsa' : 'bolsas') : uno ? 'unidad' : 'unidades';
}

/** "13,5 bolsas", "80 g", "1,2 kg", "96 unidades". */
export function cantidadConUnidad(unidad: UnidadRelleno, n: number): string {
  if (unidad === 'kg' && Math.round(n * 1000) < 1000) return `${Math.round(n * 1000)} g`;
  return `${cantidadCorta(unidad, n)} ${nombreUnidad(unidad, n)}`;
}

/** Lo que gasta un producto, en la unidad en que se cuenta el relleno. */
export function gastoPorProducto(unidad: UnidadRelleno, valor: number): number {
  return unidad === 'bolsa' ? 1 / valor : unidad === 'kg' ? valor / 1000 : valor;
}

/** Lo que pesa una bolsa de carne o de pollo, dicho por el local. */
export const GRAMOS_BOLSA = 180;

/** El rendimiento como se lee y se escribe: en gramos, o en unidades si se cuenta así. */
export function rindeEnGramos(unidad: UnidadRelleno, valor: number): number {
  return unidad === 'bolsa' ? Math.round(GRAMOS_BOLSA / valor) : valor;
}

/** Al revés: la base guarda cuántos salen de una bolsa. */
export function rindeDesdeGramos(unidad: UnidadRelleno, gramos: number): number {
  return unidad === 'bolsa' ? Math.round((GRAMOS_BOLSA / gramos) * 100) / 100 : gramos;
}

/** Cuántos de un producto salen con lo que hay. */
export function alcanzaPara(relleno: RellenoLocal, valor: number): number {
  // El margen perdona el redondeo a tres decimales (un tercio de bolsa).
  return Math.floor(((relleno.cantidad ?? 0) + 0.002) / gastoPorProducto(relleno.unidad, valor));
}

export function quedaPoco(r: RellenoLocal): boolean {
  return r.cantidad != null && r.cantidad <= r.avisarCon;
}

/** Lo que va a descontar un pedido al aceptarlo: { 'carne-mechada': 1.5, … }. */
export function usoDelPedido(
  items: Pick<ItemPedido, 'productoId' | 'nombre' | 'cantidad' | 'opciones' | 'acompañamientos'>[],
  rellenos: Pick<RellenoLocal, 'id' | 'unidad'>[],
  rendimientos: Rendimiento[]
): Record<string, number> {
  const uso: Record<string, number> = {};
  const sumar = (id: string, n: number) => {
    uso[id] = (uso[id] ?? 0) + n;
  };
  const producto = (id: string, n: number) => {
    for (const r of rendimientos) {
      if (r.productoId !== id) continue;
      const relleno = rellenos.find((x) => x.id === r.rellenoId);
      if (relleno) sumar(relleno.id, n * gastoPorProducto(relleno.unidad, r.valor));
    }
  };
  for (const item of items) {
    if (item.productoId) producto(item.productoId, item.cantidad);
    for (const o of item.opciones) producto(o.opcionId, item.cantidad * (o.cantidad || 1));
    // "6 tequeños" incluidos en un combo, o de regalo por el cupón de sellos.
    for (const texto of item.productoId ? item.acompañamientos : [...item.acompañamientos, item.nombre]) {
      const n = /^(\d+) teque/i.exec(texto)?.[1];
      if (n) sumar(TEQUENOS, item.cantidad * Number(n));
    }
  }
  return uso;
}

/** Para la cocina: [{ nombre: 'Carne mechada', cantidad: '1,5 bolsas (270 g)' }, …]. */
export function ingredientesDelUso(uso: Record<string, number>, rellenos: RellenoLocal[]): { id: string; nombre: string; cantidad: string }[] {
  return rellenos
    .filter((r) => (uso[r.id] ?? 0) > 0)
    .map((r) => {
      const n = uso[r.id];
      const cantidad = r.unidad === 'bolsa' ? `${numeroCorto(n * GRAMOS_BOLSA, 0)} g (${cantidadConUnidad(r.unidad, n)})` : cantidadConUnidad(r.unidad, n);
      return { id: r.id, nombre: r.nombre, cantidad };
    });
}

/** "1,5 bolsas de carne mechada, 50 g de queso blanco y 12 tequeños". */
export function textoUso(uso: Record<string, number>, rellenos: RellenoLocal[]): string {
  const partes = rellenos
    .filter((r) => (uso[r.id] ?? 0) > 0)
    .map((r) =>
      r.unidad === 'unidad'
        ? `${cantidadCorta(r.unidad, uso[r.id])} ${r.nombre.toLowerCase()}`
        : `${cantidadConUnidad(r.unidad, uso[r.id])} de ${r.nombre.toLowerCase()}`
    );
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : (partes[0] ?? '');
}
