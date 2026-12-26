import type { DatosCostos, DetalleCosto, RegistroCosto } from '@sabor/types';

import { leerCantidad } from './costos';
import { numeroCorto } from './rellenos';

// En Costos cada cosa se guarda siempre en su unidad (kg, litros o unidades),
// pero se escribe como venga: 200 gramos, 3 cabezas de ajo, 2 maples de huevos.

export interface Medida {
  id: string; // "gramos"
  una: string; // "gramo"
  /** Cuánto es en la unidad de la cosa; null: depende de cuánto pesa cada una. */
  factor: number | null;
}

/** Una cantidad como la escribe la dueña. `pesa`: gramos de cada una. */
export interface Escrito {
  cantidad: string;
  medida: string;
  pesa: string;
}

// Cómo se cuenta lo que se compra por peso y cuántos gramos pesa, más o menos.
const PIEZAS: Record<string, { varias: string; una: string; pesa?: number }> = {
  ajo: { varias: 'cabezas', una: 'cabeza', pesa: 50 },
  cebolla: { varias: 'unidades', una: 'unidad', pesa: 150 },
  morron: { varias: 'unidades', una: 'unidad', pesa: 200 },
  verdeo: { varias: 'atados', una: 'atado', pesa: 200 },
  cilantro: { varias: 'atados', una: 'atado', pesa: 100 },
  porotos: { varias: 'paquetes', una: 'paquete' },
  'harina-pan': { varias: 'paquetes', una: 'paquete', pesa: 1000 },
  'harina-trigo': { varias: 'paquetes', una: 'paquete', pesa: 1000 },
  azucar: { varias: 'paquetes', una: 'paquete', pesa: 1000 },
  sal: { varias: 'paquetes', una: 'paquete' },
  pimenton: { varias: 'paquetes', una: 'paquete' },
  adobo: { varias: 'paquetes', una: 'paquete' },
  onoto: { varias: 'paquetes', una: 'paquete' },
  levadura: { varias: 'paquetes', una: 'paquete' },
};
const PIEZA = { varias: 'unidades', una: 'unidad' };

const DOCENA: Medida = { id: 'docenas', una: 'docena', factor: 12 };

/** Las unidades en que se puede escribir algo; la primera es la suya. */
export function medidasDe(id: string, unidad: string): Medida[] {
  if (unidad === 'kg') {
    const medidas: Medida[] = [
      { id: 'kg', una: 'kg', factor: 1 },
      { id: 'gramos', una: 'gramo', factor: 0.001 },
    ];
    const pieza = PIEZAS[id] ?? PIEZA;
    return id.startsWith('prep-') ? medidas : [...medidas, { id: pieza.varias, una: pieza.una, factor: null }];
  }
  if (unidad === 'litros') {
    return [
      { id: 'litros', una: 'litro', factor: 1 },
      { id: 'ml', una: 'ml', factor: 0.001 },
    ];
  }
  const suya: Medida = unidad === 'unid.' ? { id: 'unidades', una: 'unidad', factor: 1 } : { id: unidad, una: unidad.replace(/s$/, ''), factor: 1 };
  if (id === 'huevos') return [suya, DOCENA, { id: 'maples', una: 'maple', factor: 30 }];
  return id.startsWith('producto:') ? [suya, DOCENA] : [suya];
}

const medidaDe = (id: string, unidad: string, medida: string) => {
  const todas = medidasDe(id, unidad);
  return todas.find((m) => m.id === medida) ?? todas[0];
};

function factorDe(id: string, unidad: string, e: Escrito): number | null {
  const { factor } = medidaDe(id, unidad, e.medida);
  if (factor != null) return factor;
  const pesa = leerCantidad(e.pesa);
  return pesa ? pesa / 1000 : null;
}

// Sin la cola de decimales de multiplicar por 0,001.
const limpio = (n: number) => Number(n.toFixed(6));

/** Lo escrito, en la unidad de la cosa; null si falta algo o no se entiende. */
export function enSuUnidad(id: string, unidad: string, e: Escrito): number | null {
  const cantidad = leerCantidad(e.cantidad);
  const factor = factorDe(id, unidad, e);
  return cantidad && factor ? limpio(cantidad * factor) || null : null;
}

/** Cambia la unidad sin cambiar cuánto es: 0,12 kg pasa a 120 gramos. */
export function pasarA(id: string, unidad: string, e: Escrito, medida: string): Escrito {
  const total = enSuUnidad(id, unidad, e);
  const nuevo = { ...e, medida };
  const factor = factorDe(id, unidad, nuevo);
  return { ...nuevo, cantidad: total && factor ? numeroCorto(total / factor, 3) : '' };
}

/** La unidad que se usó la última vez para eso (al comprar o al preparar), o la suya. */
export function medidaUsada(datos: DatosCostos, id: string, unidad: string, preparando = false): Pick<Escrito, 'medida' | 'pesa'> {
  const medidas = medidasDe(id, unidad);
  const deEsto = (r: RegistroCosto) => r.detalle.filter((d) => d.id === id);
  const cargas = datos.registros.filter((r) => r.tipo !== 'conteo');
  const medida = cargas.filter((r) => (r.tipo === 'preparacion') === preparando).flatMap(deEsto).pop()?.escrito?.medida;
  const pesa = cargas.flatMap(deEsto).filter((d) => d.escrito?.pesa).pop()?.escrito?.pesa ?? PIEZAS[id]?.pesa;
  return {
    medida: medidas.some((m) => m.id === medida) ? medida! : medidas[0].id,
    pesa: pesa ? numeroCorto(pesa, 1) : '',
  };
}

/** Lo que se guarda además de la cantidad, para volver a mostrarlo como se escribió. */
export function comoSeEscribio(id: string, unidad: string, e: Escrito): Pick<DetalleCosto, 'escrito'> {
  const m = medidaDe(id, unidad, e.medida);
  if (m.id === medidasDe(id, unidad)[0].id) return {};
  return { escrito: { cantidad: leerCantidad(e.cantidad) ?? 0, medida: m.id, ...(m.factor == null ? { pesa: leerCantidad(e.pesa) ?? 0 } : {}) } };
}

/** En singular, si se cuenta por pieza ("cabeza") o por paquete cerrado ("maple"). */
export function pieza(id: string, unidad: string, medida: string): string | null {
  const m = medidaDe(id, unidad, medida);
  return m.factor == null || m.factor > 1 ? m.una : null;
}
export const pidePeso = (id: string, unidad: string, medida: string) => medidaDe(id, unidad, medida).factor == null;
