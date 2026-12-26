import type { OpcionElegida } from '@sabor/types';

// Las empanadas se ven iguales por fuera: el local les marca puntos en la masa
// según el relleno. Acá está esa guía, para mostrársela a quien las pidió.

export interface MarcaEmpanada {
  id: string; // el del producto y el de la opción del combo, sin "empanada-"
  nombre: string;
  lleva?: string; // qué tiene, cuando el nombre no lo dice
  puntos: [number, number][]; // en % del ancho y del alto del dibujo
  explicacion: string; // vale aunque la empanada esté dada vuelta
}

export const MARCAS_EMPANADA: MarcaEmpanada[] = [
  { id: 'queso', nombre: 'Queso', puntos: [], explicacion: 'sin puntos' },
  { id: 'porotos', nombre: 'Porotos', puntos: [[50, 17]], explicacion: '1 punto arriba' },
  { id: 'carne', nombre: 'Carne', puntos: [[89, 82]], explicacion: '1 punto en una punta' },
  {
    id: 'pelua',
    nombre: 'Pelúa',
    lleva: 'carne y queso',
    puntos: [[12, 82], [88, 82]],
    explicacion: '1 punto en cada punta',
  },
  { id: 'pollo', nombre: 'Pollo', puntos: [[86, 63], [92, 87]], explicacion: '2 puntos juntos en una punta' },
  {
    id: 'catira',
    nombre: 'Catira',
    lleva: 'pollo y queso',
    puntos: [[10, 87], [86, 63], [92, 87]],
    explicacion: '2 puntos en una punta y 1 en la otra',
  },
  {
    id: 'domino',
    nombre: 'Dominó',
    lleva: 'porotos y queso',
    puntos: [[50, 14], [92, 87]],
    explicacion: '1 punto arriba y 1 en una punta',
  },
  {
    id: 'pabellon',
    nombre: 'Pabellón',
    lleva: 'carne, queso y porotos',
    puntos: [[50, 13], [9, 85], [91, 85]],
    explicacion: '1 punto arriba y 1 en cada punta',
  },
];

interface ItemConEmpanadas {
  productoId?: string | null;
  nombre: string;
  cantidad: number;
  opciones: Pick<OpcionElegida, 'opcionId' | 'cantidad'>[];
}

export interface EmpanadasPedidas {
  marca: MarcaEmpanada;
  cantidad: number;
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Las empanadas de un pedido, sueltas o dentro de un combo, juntas por relleno. */
export function empanadasDelPedido(items: ItemConEmpanadas[]): EmpanadasPedidas[] {
  const cantidades = new Map<string, number>();
  const sumar = (id: string | undefined, n: number) => {
    if (id) cantidades.set(id, (cantidades.get(id) ?? 0) + n);
  };
  for (const item of items) {
    if (item.productoId?.startsWith('empanada-')) sumar(item.productoId.slice('empanada-'.length), item.cantidad);
    else {
      // El seguimiento del cliente trae solo el nombre: "Empanada de Carne Mechada".
      const relleno = /^empanada (?:de )?(\S+)/.exec(sinTildes(item.nombre))?.[1];
      sumar(relleno, item.cantidad);
    }
    for (const o of item.opciones) {
      if (o.opcionId.startsWith('empanada-')) sumar(o.opcionId.slice('empanada-'.length), item.cantidad * (o.cantidad || 1));
    }
  }
  return MARCAS_EMPANADA.flatMap((marca) => {
    const cantidad = cantidades.get(marca.id);
    return cantidad ? [{ marca, cantidad }] : [];
  });
}

/** Para sumar al WhatsApp del cliente; vacío si no pidió empanadas. */
export function textoEmpanadas(items: ItemConEmpanadas[], sitio: string): string {
  const pedidas = empanadasDelPedido(items);
  if (!pedidas.length) return '';
  return [
    'Así reconocés tus empanadas, por los puntos de la masa:',
    ...pedidas.map(({ marca }) => `• ${marca.nombre}${marca.lleva ? ` (${marca.lleva})` : ''}: ${marca.explicacion}`),
    `Con dibujos: ${sitio}/empanadas?r=${pedidas.map((p) => p.marca.id).join(',')}`,
  ].join('\n');
}
