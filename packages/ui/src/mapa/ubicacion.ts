import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

/**
 * Coordenadas de una dirección escrita, para mostrarla en el mapa de la app.
 * Primero prueba el geocoder del celular y si no encuentra nada usa Nominatim (OpenStreetMap).
 */
export async function buscarCoordenadas(direccion: string): Promise<{ latitud: number; longitud: number } | null> {
  const consulta = direccion.trim();
  if (!consulta) {
    return null;
  }

  if (Platform.OS !== 'web') {
    try {
      const [lugar] = await Location.geocodeAsync(consulta);
      if (lugar) {
        return { latitud: lugar.latitude, longitud: lugar.longitude };
      }
    } catch {
      // Sigue con Nominatim.
    }
  }

  try {
    const respuesta = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=es&q=${encodeURIComponent(consulta)}`,
    );
    const [lugar] = (await respuesta.json()) as { lat: string; lon: string }[];
    return lugar ? { latitud: Number(lugar.lat), longitud: Number(lugar.lon) } : null;
  } catch {
    return null;
  }
}

/** Une la dirección escrita con ciudad/provincia (si no las trae) para que el buscador no se confunda. */
export function consultaCompleta(direccion: string, contexto?: string) {
  const consulta = direccion.trim();
  if (!consulta || !contexto) {
    return consulta;
  }
  return consulta.toLowerCase().includes(contexto.split(',')[0].trim().toLowerCase()) ? consulta : `${consulta}, ${contexto}`;
}

/** Enlace de Google Maps que busca la dirección en texto (nunca coordenadas). */
export function urlGoogleMaps(direccion: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion.trim())}`;
}

/**
 * Abre Google Maps buscando la dirección escrita (nunca coordenadas), así se ve
 * "San Ignacio 663" y no un par de números. Pestaña nueva en web, app de mapas en el celular.
 */
export function abrirDireccionEnMapa(direccion: string) {
  const consulta = direccion.trim();
  if (!consulta) {
    return Promise.resolve();
  }

  const url = urlGoogleMaps(consulta);
  // En web, Linking.openURL abre una pestaña nueva.
  return Linking.openURL(url);
}

/** Enlace de Google Maps a un punto exacto (el pin que marcó el cliente o el GPS). */
export function urlGoogleMapsPunto(latitud: number, longitud: number) {
  return `https://www.google.com/maps/search/?api=1&query=${latitud},${longitud}`;
}

/** Abre Google Maps en un punto exacto: para revisar un pin que no tiene una dirección con nombre. */
export function abrirPuntoEnMapa(latitud: number, longitud: number) {
  return Linking.openURL(urlGoogleMapsPunto(latitud, longitud));
}

// Palabras que cortan la dirección: lo que sigue son indicaciones, no la calle.
const CORTE_DETALLE = /\b(?:esquina|esq\.?|entre|barrio|b°|bajada|lote|casa|depto|dpto|piso|timbre|frente)\b/i;

/**
 * "Adolfo Alsina 3048 (Barrio Falcón, bajada Office Park)" → "Adolfo Alsina 3048".
 * null si el texto no empieza con calle + altura.
 */
export function calleConAltura(texto: string): string | null {
  const limpio = texto
    .replace(/\([^)]*\)/g, ' ')
    .split(/[,;]/)[0]
    .split(CORTE_DETALLE)[0]
    .replace(/\s+/g, ' ')
    .trim();
  return limpio.match(/^\D{3,}?\s\d{1,5}\b/)?.[0].trim() ?? null;
}

const palabrasLargas = (texto: string): string[] =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-zñ]{4,}/g) ?? [];

/**
 * La dirección más exacta de un pedido para buscarla en un mapa (Google Maps u
 * OpenStreetMap): calle + altura + localidad, sin paréntesis ni indicaciones.
 * Junta lo que escribió el cliente (a veces la altura quedó en "piso, depto":
 * "Adolfo Alsina — Adolfo Alsina 3048 (Barrio Falcón…)") con la localidad que
 * encontró el buscador. Aunque haya marcado un pin: el mapa puede llamar distinto a
 * esa calle (OpenStreetMap y TomTom le dicen "French" a un tramo de Adolfo Alsina).
 */
export function direccionExactaPedido(
  pedido: { direccionEntrega: string | null; direccionMapa: string | null; ubicacionMarcada: boolean },
  contexto?: string,
): string {
  const [principal = '', ...resto] = (pedido.direccionEntrega ?? '').split(' — ');
  const detalle = resto.join(' — ');
  const enMapa = (pedido.direccionMapa ?? '').replace(' (marcado en el mapa)', '').trim();
  // Siempre lo que escribió el cliente. Lo que encontró el mapa solo si no escribió nada.
  if (!principal.trim()) {
    return consultaCompleta(enMapa, contexto);
  }

  // La altura en el detalle solo vale si es la misma calle ("Casa 5" no es una calle).
  const delDetalle = calleConAltura(detalle);
  const mismaCalle = (texto: string) => {
    const claves = palabrasLargas(principal.split(',')[0]);
    return claves.length === 0 || palabrasLargas(texto).some((p) => claves.includes(p));
  };
  const calle =
    calleConAltura(principal) ??
    (delDetalle && mismaCalle(delDetalle) ? delDetalle : null) ??
    principal.replace(/\([^)]*\)/g, ' ').split(CORTE_DETALLE)[0].split(',')[0].replace(/\s+/g, ' ').trim();

  // Localidad: la que escribió el cliente (después de la coma) o la que encontró el buscador.
  const localidadEscrita = principal.replace(/\([^)]*\)/g, ' ').split(',').slice(1).map((p) => p.trim()).filter(Boolean);
  const localidadMapa = enMapa.split(',').slice(1).map((p) => p.trim()).filter(Boolean);
  const localidad = (localidadEscrita.length ? localidadEscrita : localidadMapa).join(', ');

  return consultaCompleta([calle, localidad].filter(Boolean).join(', '), contexto);
}

/** ¿El buscador ubicó la casa (con altura) o solo la calle, en algún punto del medio? */
export function ubicacionConAltura(direccionMapa: string | null) {
  return /\d/.test((direccionMapa ?? '').split(',')[0]);
}

// El permiso se pide una sola vez por sesión (si lo niega, no se vuelve a molestar).
let permisoGeocoder: boolean | null = null;

/**
 * Busca la dirección con el geocodificador del celular: en Android es el de
 * Google (gratis y sin clave), que conoce alturas y nombres de calles que
 * OpenStreetMap tiene mal (ej. el tramo de Adolfo Alsina que OSM llama "French").
 * Necesita el permiso de ubicación, pero no usa el GPS. En web no existe: null.
 */
export async function geocodificarEnCelular(direccion: string): Promise<{ latitud: number; longitud: number } | null> {
  const consulta = direccion.trim();
  if (Platform.OS === 'web' || !consulta) {
    return null;
  }
  try {
    if (permisoGeocoder === null) {
      permisoGeocoder = (await Location.requestForegroundPermissionsAsync()).granted;
    }
    if (!permisoGeocoder) {
      return null;
    }
    const [lugar] = await Location.geocodeAsync(consulta);
    return lugar ? { latitud: lugar.latitude, longitud: lugar.longitude } : null;
  } catch {
    return null;
  }
}
