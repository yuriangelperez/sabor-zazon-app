import type { HorarioLocal } from '@sabor/utils';

// Datos del local tomados de la web anterior (Web-Sabor-Sazon).
// Cuando exista la tabla de configuración en Supabase, esto se lee de ahí.
export const LOCAL = {
  nombre: 'Sabor y Sazón',
  eslogan: 'El auténtico sabor venezolano',
  calle: 'San Ignacio 663',
  localidad: 'Manuel Alberti, Pilar, Buenos Aires, Argentina',
  // Dirección para ubicar el local en el mapa de la app. Si conocés las coordenadas exactas,
  // cargalas en `coordenadas` y no se busca la dirección.
  direccionMapa: 'San Ignacio 663, Manuel Alberti, Pilar, Buenos Aires, Argentina',
  // Se agrega a la dirección que encontró el mapa al abrirla en Google Maps,
  // así no la confunde con otra calle igual de otra provincia (hay un Pilar en Córdoba).
  contextoGoogle: 'Buenos Aires, Argentina',
  // Únicas localidades con delivery: el checkout no deja pedir delivery a otra
  // (con "Otra" ofrece retirar en el local).
  localidadesDelivery: ['Manuel Alberti', 'Del Viso', 'Tortuguitas'],
  coordenadas: null as { latitud: number; longitud: number } | null,
  horario: { apertura: '10:00', cierre: '22:00' } satisfies HorarioLocal,
  diasAtencion: 'Lunes a Domingo',
  whatsapps: [
    { etiqueta: '+54 9 11 2552-3930', numero: '5491125523930' },
    { etiqueta: '+54 9 3757 61-2971', numero: '5493757612971' },
  ],
} as const;

export function whatsappUrl(numero: string, mensaje = '¡Hola! Quiero hacer una consulta.') {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
