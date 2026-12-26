import type { NumerosTablero } from '@sabor/types';

// Períodos del tablero: hoy, esta semana (desde el lunes) y este mes, cada uno
// contra el anterior hasta la misma altura (a las 15, los dos cuentan hasta las 15).
export type Periodo = 'hoy' | 'semana' | 'mes';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const claveDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function sumarDias(d: Date, dias: number): Date {
  const copia = new Date(d);
  copia.setDate(copia.getDate() + dias);
  return copia;
}

function inicio(periodo: Periodo, ahora: Date): Date {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), periodo === 'mes' ? 1 : ahora.getDate());
  return periodo === 'semana' ? sumarDias(d, -((d.getDay() + 6) % 7)) : d;
}

export function calcularPeriodo(periodo: Periodo, ahora: Date) {
  const desde = inicio(periodo, ahora);
  let antesDesde = sumarDias(desde, -7);
  let antesHasta = sumarDias(ahora, -7);
  if (periodo === 'mes') {
    antesDesde = new Date(desde.getFullYear(), desde.getMonth() - 1, 1);
    // El 31 se compara contra el mes anterior entero, aunque tenga menos días.
    antesHasta = new Date(Math.min(antesDesde.getTime() + (ahora.getTime() - desde.getTime()), desde.getTime()));
  }
  const dia = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]}`;
  return {
    desde,
    hasta: new Date(ahora.getTime() + 60_000), // lo que entra mientras se consulta
    antesDesde,
    antesHasta,
    fecha:
      periodo === 'hoy'
        ? `${mayuscula(DIAS[ahora.getDay()])} ${dia(ahora)}`
        : periodo === 'semana'
          ? `Desde el lunes ${dia(desde)}`
          : `${mayuscula(MESES[ahora.getMonth()])}, hasta el ${ahora.getDate()}`,
    contra:
      periodo === 'hoy'
        ? `vs. el ${DIAS[ahora.getDay()]} pasado`
        : periodo === 'semana'
          ? 'vs. la semana pasada'
          : `vs. ${MESES[antesDesde.getMonth()]}`,
  };
}

/** "+12%", "−3%", "Igual"; null si antes no hubo nada con qué comparar. */
export function compararCon(ahora: number, antes: number): string | null {
  if (!antes) return null;
  const pct = Math.round(((ahora - antes) / antes) * 100);
  return pct === 0 ? 'Igual' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`;
}

export interface PuntoSerie {
  clave: string;
  nombre: string; // "20:00 a 21:00", "Viernes 25"
  eje: string;
  ventas: number;
  pedidos: number;
  propinas: number;
}

/** Completa con ceros las horas o los días sin ventas. */
export function armarSerie(periodo: Periodo, serie: NumerosTablero['serie'], ahora: Date): PuntoSerie[] {
  const de = (clave: string) => serie.find((s) => s.clave === clave) ?? { ventas: 0, pedidos: 0, propinas: 0 };

  if (periodo === 'hoy') {
    const horas = serie.map((s) => Number(s.clave));
    if (horas.length === 0) return [];
    const primera = Math.min(...horas);
    const ultima = Math.max(...horas, ahora.getHours());
    return Array.from({ length: ultima - primera + 1 }, (_, i) => {
      const h = primera + i;
      const { ventas, pedidos, propinas } = de(String(h));
      return { clave: String(h), nombre: `${h}:00 a ${h + 1}:00`, eje: String(h), ventas, pedidos, propinas };
    });
  }

  const puntos: PuntoSerie[] = [];
  for (let d = inicio(periodo, ahora); d <= ahora; d = sumarDias(d, 1)) {
    const { ventas, pedidos, propinas } = de(claveDia(d));
    const n = d.getDate();
    puntos.push({
      clave: claveDia(d),
      nombre: `${mayuscula(DIAS[d.getDay()])} ${n}`,
      eje: periodo === 'semana' ? DIAS[d.getDay()].slice(0, 3) : n === 1 || n % 5 === 0 ? String(n) : '',
      ventas,
      pedidos,
      propinas,
    });
  }
  return puntos.some((p) => p.pedidos > 0) ? puntos : [];
}
