import { asegurarConfiguracion, supabase } from './supabaseClient';

// Avisos al cliente en la app instalada (migración 0010 y función `avisos`).
export interface SuscripcionPush {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function getClaveAvisos(): Promise<string> {
  asegurarConfiguracion();
  const { data, error } = await supabase.functions.invoke<{ clave: string }>('avisos', { body: { clave: true } });
  if (error || !data?.clave) throw new Error('Los avisos no están disponibles en este momento.');
  return data.clave;
}

export async function guardarSuscripcion(s: SuscripcionPush, promociones: boolean): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('guardar_suscripcion', {
    p_endpoint: s.endpoint,
    p_p256dh: s.p256dh,
    p_auth: s.auth,
    p_promociones: promociones,
  });
  if (error) throw error;
}

export async function quitarSuscripcion(endpoint: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('quitar_suscripcion', { p_endpoint: endpoint });
  if (error) throw error;
}

/** null si este dispositivo no recibe avisos; si no, si recibe promociones. */
export async function verSuscripcion(endpoint: string): Promise<boolean | null> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('ver_suscripcion', { p_endpoint: endpoint });
  if (error) throw error;
  return data as boolean | null;
}
