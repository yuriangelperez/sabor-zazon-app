import type {
  DatosCostos,
  DetalleCosto,
  Producto,
  RegistroCosto,
  RellenoLocal,
  Rendimiento,
  UnidadInsumo,
  VentasCanal,
} from '@sabor/types';

import { precioConDescuento } from './precios';
import { gastoPorProducto } from './rellenos';

// Las cuentas de Costos: cuánto cuesta cada cosa y a cuánto conviene venderla.

export type GrupoInsumo = 'principal' | 'condimento' | 'envase' | 'producto';
export interface Insumo {
  nombre: string;
  unidad: UnidadInsumo;
  grupo: GrupoInsumo;
}

const insumo = (nombre: string, unidad: UnidadInsumo, grupo: GrupoInsumo): Insumo => ({ nombre, unidad, grupo });
export const INSUMOS: Record<string, Insumo> = {
  carne: insumo('Carne', 'kg', 'principal'),
  pollo: insumo('Pollo', 'kg', 'principal'),
  queso: insumo('Queso llanero', 'kg', 'principal'),
  porotos: insumo('Porotos negros', 'kg', 'principal'),
  'harina-pan': insumo('Harina PAN', 'kg', 'principal'),
  'harina-trigo': insumo('Harina de trigo', 'kg', 'principal'),
  cebolla: insumo('Cebolla', 'kg', 'condimento'),
  morron: insumo('Morrón', 'kg', 'condimento'),
  ajo: insumo('Ajo', 'kg', 'condimento'),
  verdeo: insumo('Cebolla de verdeo', 'kg', 'condimento'),
  cilantro: insumo('Cilantro', 'kg', 'condimento'),
  pimenton: insumo('Pimentón en polvo', 'kg', 'condimento'),
  adobo: insumo('Adobo', 'kg', 'condimento'),
  onoto: insumo('Onoto', 'kg', 'condimento'),
  aceite: insumo('Aceite', 'litros', 'condimento'),
  huevos: insumo('Huevos', 'unid.', 'condimento'),
  levadura: insumo('Levadura', 'kg', 'condimento'),
  azucar: insumo('Azúcar', 'kg', 'condimento'),
  sal: insumo('Sal', 'kg', 'condimento'),
  'caja-grande': insumo('Caja grande', 'unid.', 'envase'),
  'caja-chica': insumo('Caja chica', 'unid.', 'envase'),
  folex: insumo('Folex', 'unid.', 'envase'),
  dip: insumo('Dip con tapa', 'unid.', 'envase'),
  'papel-base': insumo('Papel de base', 'unid.', 'envase'),
  'papel-arepa': insumo('Papel para arepas', 'unid.', 'envase'),
  camiseta: insumo('Bolsa camiseta', 'unid.', 'envase'),
  arranque: insumo('Bolsa de arranque', 'unid.', 'envase'),
  cinta: insumo('Cinta adhesiva', 'rollos', 'envase'),
};

// Precio aproximado, solo para repartir una compra de la que se sabe el total.
const REFERENCIA: Record<string, number> = {
  carne: 11600, pollo: 12300, queso: 9000, porotos: 4000, 'harina-pan': 4850, 'harina-trigo': 1200,
  cebolla: 1200, morron: 4500, ajo: 8000, verdeo: 4000, cilantro: 6000, pimenton: 15000, adobo: 12000,
  onoto: 20000, aceite: 3500, huevos: 250, levadura: 25000, azucar: 1300, sal: 1200, 'caja-grande': 700,
  'caja-chica': 300, folex: 50, dip: 100, 'papel-base': 30, 'papel-arepa': 40, camiseta: 60, arranque: 20, cinta: 3000,
};

export interface Preparacion {
  nombre: string;
  unidad: string; // "bolsas"
  una: string; // "bolsa"
  /** Cantidades de ejemplo, hasta que se cargue una preparación real. */
  usa: Record<string, number>;
  sale: number;
}
const SAZON = { aceite: 0.15, pimenton: 0.03, adobo: 0.03, onoto: 0.02, sal: 0.05 };
export const PREPARACIONES: Record<string, Preparacion> = {
  'prep-picado': { nombre: 'Picado de verduras', unidad: 'kg', una: 'kg', usa: { cebolla: 2.3, morron: 1.2, ajo: 0.12, verdeo: 0.5 }, sale: 4 },
  'prep-carne': { nombre: 'Carne mechada', unidad: 'bolsas', una: 'bolsa', usa: { carne: 5, 'prep-picado': 2, ...SAZON, arranque: 20 }, sale: 20 },
  'prep-pollo': { nombre: 'Pollo desmechado', unidad: 'bolsas', una: 'bolsa', usa: { pollo: 5, 'prep-picado': 2, ...SAZON, arranque: 20 }, sale: 20 },
  'prep-porotos': {
    nombre: 'Porotos cocidos', unidad: 'kg', una: 'kg',
    usa: { porotos: 1, 'prep-picado': 0.5, aceite: 0.05, pimenton: 0.01, adobo: 0.01, sal: 0.02 }, sale: 2.3,
  },
  'prep-tequenos': {
    nombre: 'Tequeños', unidad: 'tequeños', una: 'tequeño',
    usa: { queso: 1, 'harina-trigo': 0.9, aceite: 0.08, levadura: 0.005, huevos: 1, azucar: 0.03, sal: 0.015 }, sale: 70,
  },
  // Las masas, con 1,85 litros de agua por kg de harina PAN (dicho por el local):
  // 200 g cada arepa y 120 g cada empanada, con todos los ingredientes.
  'prep-arepa': { nombre: 'Masa de arepa', unidad: 'arepas', una: 'arepa', usa: { 'harina-pan': 1, sal: 0.02 }, sale: 14 },
  'prep-empanada': {
    nombre: 'Masa de empanada', unidad: 'empanadas', una: 'empanada',
    usa: { 'harina-pan': 1, 'harina-trigo': 0.1, azucar: 0.04, sal: 0.02, pimenton: 0.005, aceite: 0.05 }, sale: 25,
  },
  'prep-salsa': {
    nombre: 'Salsa de ajo', unidad: 'dips', una: 'dip',
    usa: { huevos: 4, ajo: 0.05, aceite: 1, sal: 0.015, cilantro: 0.05 }, sale: 20,
  },
};

/** El relleno de la pantalla Rellenos que es lo mismo (saborsazon.relleno_de_costo). */
export const RELLENO_DE: Record<string, string> = {
  queso: 'queso',
  'prep-carne': 'carne-mechada',
  'prep-pollo': 'pollo',
  'prep-porotos': 'porotos',
  'prep-tequenos': 'queso-llanero',
};
const DE_RELLENO = Object.fromEntries(Object.entries(RELLENO_DE).map(([a, b]) => [b, a]));

// Productos que se venden solo en PedidosYa.
export const SOLO_PEDIDOSYA: { id: string; nombre: string; categoria: string }[] = [
  { id: 'arepa-viuda', nombre: 'Arepa viuda (sin relleno)', categoria: 'arepa' },
  { id: 'tequenos:5', nombre: '5 tequeños con salsa', categoria: 'tequeño' },
  { id: 'tequenos:10', nombre: 'Tequeños fritos x10', categoria: 'tequeño' },
  { id: 'tequenos-6-y-2-arepas', nombre: '6 tequeños, 2 arepas y 2 salsas', categoria: 'combo' },
];
// Las salsas que van con el producto, cuando el menú no lo dice (dicho por el local).
const SALSAS: Record<string, number> = { 'tequenos-fritos-6': 1, 'tequenos-fritos-12': 1, 'tequenos-20': 2 };
const SIMPLES = { arepa: ['pollo', 'carne', 'queso', 'domino'], empanada: ['pollo', 'carne', 'queso', 'domino'] };

export type Canal = 'pagina' | 'pedidosya';
export type Receta = Record<string, number>;

/** "12,5" y "1.500" → 12.5 y 1500; null si no es un número mayor que cero. */
export function leerCantidad(texto: string): number | null {
  const t = texto.trim();
  const n = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)
    ? Number(t.replace(/\./g, '').replace(',', '.'))
    : /^\d+([.,]\d+)?$/.test(t)
      ? Number(t.replace(',', '.'))
      : NaN;
  return n > 0 ? n : null;
}

/** "$ 60.000" → 60000. */
export const leerPesos = (texto: string) => Number(texto.replace(/,\d{0,2}$/, '').replace(/\D/g, '')) || 0;

/** Redondea para arriba a un precio terminado en 499 o 999; los de menos de $2.000, en 99. */
export function redondearPrecio(n: number): number {
  const paso = n < 2000 ? 100 : 500;
  // El redondeo previo evita que un error de decimales suba un escalón.
  return Math.ceil((Math.round(n * 100) / 100 + 1) / paso) * paso - 1;
}

function sumar(a: Receta, b: Receta, veces = 1): Receta {
  const r = { ...a };
  for (const [id, n] of Object.entries(b)) r[id] = (r[id] ?? 0) + n * veces;
  return r;
}

export interface Calculadora {
  nombre: (id: string) => string;
  /** En singular, para "por kg" y "por bolsa". */
  por: (id: string) => string;
  unidad: (id: string) => string;
  grupo: (id: string) => GrupoInsumo | 'preparacion';
  insumos: string[];
  /** Lo que cuesta una unidad; lo que no se sabe cuenta 0 y queda en `falta`. */
  precio: (id: string) => number;
  falta: (ids: string[]) => string[];
  /** Lo que se usó la última vez y cuánto salió; `ejemplo` si nunca se cargó. */
  tanda: (id: string) => { usa: Receta; sale: number; ejemplo: boolean };
  /** Precios pagados por unidad, del más viejo al más nuevo (sin los aproximados). */
  pagado: Record<string, number[]>;
  /** null: nunca se contó ni se compró. */
  stock: (id: string) => number | null;
  receta: (productoId: string, canal: Canal) => Receta | null;
  opcion: (opcionId: string) => Receta;
  costo: (r: Receta) => number;
}

const SIN_COSTEAR = 'producto:';

// La freidora lleva 6 litros y se cambia cada dos semanas (dicho por el local).
// Cuánto se fríe en ese tiempo es una estimación: 144 arepas o empanadas, y un
// tequeño cuenta como 0,3.
const LITROS_FREIDORA = 6;
const FRITOS_POR_CAMBIO = 144;
const FREIR = LITROS_FREIDORA / FRITOS_POR_CAMBIO;

export function calcularCostos(
  datos: DatosCostos,
  productos: Producto[],
  rellenos: RellenoLocal[],
  rendimientos: Rendimiento[]
): Calculadora {
  const lista: Record<string, Insumo> = { ...INSUMOS };
  for (const i of datos.insumos) lista[i.id] = { nombre: i.nombre, unidad: i.unidad, grupo: 'condimento' };

  // El costo es el de la última compra (o el último escrito): si algo subió, el
  // precio de venta se calcula con lo que va a costar reponerlo.
  const precios: Record<string, number> = {};
  const pagado: Record<string, number[]> = {};
  const contado: Record<string, number> = {};
  const ultima: Record<string, RegistroCosto> = {};
  const mover = (id: string, n: number) => {
    if (!RELLENO_DE[id] && (n > 0 || contado[id] != null)) contado[id] = Math.max(0, (contado[id] ?? 0) + n);
  };
  for (const r of datos.registros) {
    if (r.tipo === 'preparacion' && r.prepara && r.salio) ultima[r.prepara] = r;
    if (r.tipo === 'preparacion' && r.prepara && r.salio && r.mueveStock) mover(r.prepara, r.salio);
    for (const d of r.detalle) {
      if (r.tipo === 'conteo') contado[d.id] = d.cantidad;
      else if (r.tipo === 'preparacion') {
        if (r.mueveStock) mover(d.id, -d.cantidad);
      } else {
        const unidad = (d.monto ?? 0) / d.cantidad;
        precios[d.id] = unidad;
        if (r.tipo === 'compra') {
          if (!d.aproximado) (pagado[d.id] ??= []).push(unidad);
          if (r.mueveStock) mover(d.id, d.cantidad);
        }
      }
    }
  }

  const tanda = (id: string): { usa: Receta; sale: number; ejemplo: boolean } => {
    const r = ultima[id];
    // El pollo se prepara como la carne (dicho por el local): hasta que carguen
    // una de pollo, sirve la última de carne.
    if (!r && id === 'prep-pollo') {
      const { usa: { carne, ...resto }, sale } = tanda('prep-carne');
      return { usa: { pollo: carne, ...resto }, sale, ejemplo: true };
    }
    if (!r) return { usa: PREPARACIONES[id].usa, sale: PREPARACIONES[id].sale, ejemplo: true };
    return { usa: r.detalle.reduce<Receta>((acc, d) => sumar(acc, { [d.id]: d.cantidad }), {}), sale: r.salio!, ejemplo: false };
  };
  // Una preparación puede llevar otra (el picado), pero nunca a sí misma.
  const precio = (id: string, camino: string[] = []): number => {
    if (!PREPARACIONES[id]) return precios[id] ?? 0;
    if (camino.includes(id)) return 0;
    const { usa, sale } = tanda(id);
    return Object.entries(usa).reduce((acc, [i, n]) => acc + n * precio(i, [...camino, id]), 0) / sale;
  };
  const faltaDe = (id: string, camino: string[] = []): string[] => {
    if (!PREPARACIONES[id]) return precios[id] ? [] : [id];
    return camino.includes(id) ? [] : Object.keys(tanda(id).usa).flatMap((i) => faltaDe(i, [...camino, id]));
  };

  const relleno = (productoId: string): Receta => {
    const r: Receta = {};
    for (const x of rendimientos) {
      const local = x.productoId === productoId ? rellenos.find((y) => y.id === x.rellenoId) : undefined;
      if (local && DE_RELLENO[local.id]) r[DE_RELLENO[local.id]] = gastoPorProducto(local.unidad, x.valor);
    }
    return r;
  };
  const BOLSA: Receta = { camiseta: 1, cinta: 0.01 };
  const SALSA: Receta = { 'prep-salsa': 1, dip: 1 };
  const opcion = (id: string): Receta =>
    id.startsWith('empanada')
      ? sumar({ 'prep-empanada': 1, aceite: FREIR }, relleno(id))
      : sumar({ 'prep-arepa': 1, aceite: FREIR, 'papel-arepa': 1 }, relleno(id));
  const tequenos = (n: number, congelados = false): Receta =>
    congelados
      ? { 'prep-tequenos': n, folex: 1, ...BOLSA }
      : { 'prep-tequenos': n, aceite: FREIR * n * 0.3, 'caja-chica': 1, 'papel-base': 1, ...BOLSA };
  /** El promedio de los rellenos simples, para lo que se elige al pedir. */
  const simple = (tipo: 'arepa' | 'empanada'): Receta =>
    SIMPLES[tipo].reduce<Receta>((acc, x) => sumar(acc, opcion(`${tipo}-${x}`), 1 / SIMPLES[tipo].length), {});
  const caja = (n: number, salsas: number): Receta =>
    sumar({ 'prep-tequenos': n, aceite: FREIR * n * 0.3, 'caja-grande': 1, 'papel-base': 1, ...BOLSA }, SALSA, salsas);

  /** Sin los rellenos que se eligen en un combo: esos se suman aparte. */
  const base = (id: string, canal: Canal): Receta | null => {
    const suelto = /^tequenos:(\d+)$/.exec(id);
    if (suelto) return sumar(tequenos(Number(suelto[1])), SALSA);
    if (id === 'tequenos-6-y-2-arepas') return caja(6, 2);
    if (id === 'arepa-viuda') return sumar(opcion(id), { 'caja-chica': 1, ...BOLSA });
    const p = productos.find((x) => x.id === id);
    if (!p) return null;
    const incluye = p.acompañamientos ?? [];
    const cuantos = incluye.reduce((acc, t) => acc + Number(/^(\d+) teque/i.exec(t)?.[1] ?? 0), 0);
    const salsas = SALSAS[id] ?? incluye.filter((t) => /salsa/i.test(t)).length;
    if (p.esCombo) return caja(cuantos, salsas);
    if (p.categoriaBase === 'acompañamiento' && /salsa/i.test(p.nombre)) return SALSA;
    const lleva = relleno(id);
    if (Object.keys(lleva).length > 0) {
      if (p.categoriaBase === 'arepa') return sumar(opcion(id), { 'caja-chica': 1, ...BOLSA });
      if (p.categoriaBase === 'empanada') return sumar(opcion(id), { 'caja-chica': 1, 'papel-base': 1, ...BOLSA });
      if (p.categoriaBase === 'tequeño') {
        // En PedidosYa todos los tequeños van con salsa.
        return sumar(tequenos(lleva['prep-tequenos'] ?? 0, /congelad/i.test(p.nombre)), SALSA, canal === 'pedidosya' ? Math.max(1, salsas) : salsas);
      }
    }
    return { [`${SIN_COSTEAR}${id}`]: 1 }; // bebidas y lo que no se prepara acá
  };
  const receta = (id: string, canal: Canal): Receta | null => {
    const r = base(id, canal);
    const e = r && elegibles(id, productos);
    return r && e ? sumar(sumar(r, simple('arepa'), e.arepa), simple('empanada'), e.empanada) : r;
  };

  for (const p of productos) {
    const id = `${SIN_COSTEAR}${p.id}`;
    if (base(p.id, 'pagina')?.[id]) lista[id] = { nombre: p.nombre, unidad: 'unid.', grupo: 'producto' };
  }

  const EN_SINGULAR: Record<UnidadInsumo, string> = { kg: 'kg', litros: 'litro', 'unid.': 'unidad', rollos: 'rollo' };
  return {
    nombre: (id) => PREPARACIONES[id]?.nombre ?? lista[id]?.nombre ?? id,
    por: (id) => PREPARACIONES[id]?.una ?? EN_SINGULAR[lista[id]?.unidad ?? 'unid.'],
    unidad: (id) => PREPARACIONES[id]?.unidad ?? lista[id]?.unidad ?? '',
    grupo: (id) => (PREPARACIONES[id] ? 'preparacion' : (lista[id]?.grupo ?? 'condimento')),
    insumos: Object.keys(lista),
    precio,
    falta: (ids) => [...new Set(ids.flatMap((i) => faltaDe(i)))],
    tanda,
    pagado,
    stock: (id) => (RELLENO_DE[id] ? (rellenos.find((r) => r.id === RELLENO_DE[id])?.cantidad ?? null) : (contado[id] ?? null)),
    receta,
    opcion,
    costo: (r) => Object.entries(r).reduce((acc, [i, n]) => acc + n * precio(i), 0),
  };
}

/** Cuántas arepas y empanadas se eligen en un combo. */
function elegibles(id: string, productos: Producto[]): { arepa: number; empanada: number } {
  if (id === 'tequenos-6-y-2-arepas') return { arepa: 2, empanada: 0 };
  const grupos = productos.find((p) => p.id === id && p.esCombo)?.gruposOpciones ?? [];
  const contar = (tipo: string) =>
    grupos.filter((g) => g.opciones.some((o) => o.id.startsWith(`${tipo}-`))).reduce((acc, g) => acc + Math.max(1, g.minimo), 0);
  return { arepa: contar('arepa'), empanada: contar('empanada') };
}

/** Sin estos no se puede dar un costo; los demás solo lo dejan un poco más bajo. */
export const faltaPrincipal = (c: Calculadora, ids: string[]) =>
  c.falta(ids).filter((i) => c.grupo(i) === 'principal' || c.grupo(i) === 'producto');

/** "carne, pollo y harina PAN"; con más de `tope`, "carne, pollo y 5 más". */
export function enumerar(c: Calculadora, ids: string[], tope = 99): string {
  const n = ids.map((i) => c.nombre(i).toLowerCase().replace('harina pan', 'harina PAN'));
  if (n.length > tope) return `${n.slice(0, tope).join(', ')} y ${n.length - tope} más`;
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : (n[0] ?? '');
}

/**
 * Reparte el total de una compra entre lo que no tiene precio, según la cantidad
 * y el último costo conocido (o uno de referencia). Tira un error para mostrar.
 */
export function repartirCompra(
  c: Calculadora,
  filas: { id: string; cantidad: number; monto: number }[],
  total: number
): DetalleCosto[] {
  const conPrecio = filas.filter((f) => f.monto > 0);
  const sin = filas.filter((f) => !f.monto);
  const sabido = conPrecio.reduce((acc, f) => acc + f.monto, 0);
  if (!total) {
    if (sin.length > 0) throw new Error('Falta cuánto pagaste: de cada cosa o el total.');
    return filas;
  }
  const valor = (f: { id: string; cantidad: number }) => (c.precio(f.id) || REFERENCIA[f.id] || 0) * f.cantidad;
  const raro = sin.find((f) => !valor(f));
  if (raro && sin.length > 1) throw new Error(`Falta cuánto pagaste por ${enumerar(c, [raro.id])}: no hay un precio anterior para calcularlo.`);
  const resto = total - sabido;
  if (sin.length ? resto <= 0 : Math.abs(resto) >= 1) throw new Error('El total no coincide con los precios que pusiste.');
  const suma = sin.reduce((acc, f) => acc + valor(f), 0);
  let queda = resto;
  return filas.map((f) => {
    if (f.monto) return f;
    // El último se lleva la diferencia del redondeo: la suma da el total justo.
    const ultimo = f === sin[sin.length - 1];
    const monto = ultimo ? queda : Math.round((resto * valor(f)) / suma);
    queda -= monto;
    return { ...f, monto, ...(sin.length > 1 ? { aproximado: true } : {}) };
  });
}

export interface PrecioCalculado {
  costo: number;
  precio: number; // a cuánto se vende hoy; 0 si no se sabe
  queda: number; // después de comida, envase, comisión y gastos fijos
  /** Lo que queda, en % de lo que entra (el precio menos la comisión). Se compara con lo que se quiere ganar. */
  gana: number;
  minimo: number;
  sugerido: number; // 0: con esos porcentajes no hay precio que alcance
  faltan: string[]; // principales sin costo: los números no valen
  sinSumar: string[]; // el resto de lo que falta
  estado: 'falta_costo' | 'falta_precio' | 'pierde' | 'poco' | 'bien';
}

/** `fijos`: qué parte de lo que entra se llevan los gastos fijos (0 a 0,9). */
export function calcularPrecio(c: Calculadora, receta: Receta, precio: number, comision: number, ganancia: number, fijos: number): PrecioCalculado {
  const ids = Object.keys(receta);
  const faltan = faltaPrincipal(c, ids);
  const costo = c.costo(receta);
  const entra = 1 - comision / 100;
  const margen = 1 - fijos - ganancia / 100;
  const queda = precio * entra * (1 - fijos) - costo;
  return {
    costo,
    precio,
    queda,
    // Para abajo: con 19,6% no dice 20% si el objetivo es 20.
    gana: precio ? Math.floor((queda / (precio * entra)) * 100 + 1e-9) : 0,
    minimo: costo / (1 - fijos) / entra,
    sugerido: margen > 0.02 ? redondearPrecio(costo / margen / entra) : 0,
    faltan,
    sinSumar: c.falta(ids).filter((i) => !faltan.includes(i)),
    estado: faltan.length
      ? 'falta_costo'
      : !precio
        ? 'falta_precio'
        : queda < 0
          ? 'pierde'
          : queda < (precio * entra * ganancia) / 100
            ? 'poco'
            : 'bien',
  };
}

export interface MercaderiaVendida {
  costo: number;
  falta: string[];
  sinCosto: string[];
}

/** Lo que costó la comida y los envases de lo que se vendió en un canal. */
export function mercaderiaVendida(c: Calculadora, v: VentasCanal, canal: Canal, productos: Producto[]): MercaderiaVendida {
  let total: Receta = {};
  const sinCosto = [...v.sinCosto];
  const elegidas = { arepa: v.arepas, empanada: 0 };
  for (const [id, n] of Object.entries(v.productos)) {
    const r = c.receta(id, canal);
    if (!r) {
      sinCosto.push(id);
      continue;
    }
    total = sumar(total, r, n);
    const e = elegibles(id, productos);
    // La receta trae el promedio de los rellenos; se cambia por los que eligieron.
    elegidas.arepa += e.arepa * n;
    elegidas.empanada += e.empanada * n;
  }
  const promedio = (tipo: 'arepa' | 'empanada') =>
    SIMPLES[tipo].reduce<Receta>((acc, x) => sumar(acc, c.opcion(`${tipo}-${x}`), 1 / SIMPLES[tipo].length), {});
  // Las arepas de los productos que no están en el menú todavía no se sumaron.
  total = sumar(total, promedio('arepa'), v.arepas);
  for (const tipo of ['arepa', 'empanada'] as const) {
    const opciones = Object.entries(v.opciones).filter(([id]) => id.startsWith(tipo));
    const n = Math.min(elegidas[tipo], opciones.reduce((acc, [, x]) => acc + x, 0));
    total = sumar(total, promedio(tipo), -n);
    for (const [id, x] of opciones) total = sumar(total, c.opcion(id), x);
  }
  if (v.tequenos) total = sumar(total, { 'prep-tequenos': v.tequenos });
  if (v.salsas) total = sumar(total, { 'prep-salsa': v.salsas, dip: v.salsas });
  // Los restos de decimales de sumar y restar no son un uso.
  const ids = Object.keys(total).filter((i) => Math.abs(total[i]) > 1e-9);
  return { costo: c.costo(total), falta: c.falta(ids), sinCosto };
}

export const precioDeVenta = (p: Producto, canal: Canal, datos: DatosCostos) =>
  canal === 'pagina' ? precioConDescuento(p) : (datos.preciosPedidosYa[p.id] ?? 0);

/** Los insumos y las preparaciones con stock propio que cambiaron de precio en la última compra. */
export function cambiosDePrecio(c: Calculadora): { id: string; ahora: number; cambio: number }[] {
  return Object.entries(c.pagado).flatMap(([id, p]) => {
    if (p.length < 2) return [];
    const cambio = p[p.length - 1] / p[p.length - 2] - 1;
    return Math.abs(cambio) > 0.02 ? [{ id, ahora: p[p.length - 1], cambio }] : [];
  });
}
