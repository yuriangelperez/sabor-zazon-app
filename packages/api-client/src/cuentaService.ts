import type { MiCuenta } from '@sabor/types';

import { asegurarConfiguracion, supabase } from './supabaseClient';

// Ingreso de clientes en la app: código por correo o Google.
// Requiere en Supabase el proveedor Email (con {{ .Token }} en la plantilla
// "Magic Link") y, para Google, sus credenciales. Ver README.

export async function pedirCodigo(email: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase() });
  if (error) throw error;
}

export async function entrarConCodigo(email: string, codigo: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: codigo, type: 'email' });
  if (error) throw error;
}

// ¿Está activado Google en Supabase? Si no, el botón no se muestra.
export async function googleActivado(): Promise<boolean> {
  try {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const respuesta = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '' },
    });
    const datos = (await respuesta.json()) as { external?: { google?: boolean } };
    return datos.external?.google === true;
  } catch {
    return false;
  }
}

// Lleva a Google y vuelve a `volverA` con ?code=…
export async function entrarConGoogle(volverA: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: volverA } });
  if (error) throw error;
}

export async function terminarIngresoGoogle(codigo: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.auth.exchangeCodeForSession(codigo);
  if (error) throw error;
}

export async function getMiCuenta(): Promise<MiCuenta | null> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('mi_cuenta');
  if (error) throw error;
  return data as MiCuenta | null;
}

export async function guardarMisDatos(nombre: string, celular: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('guardar_mis_datos', { p_nombre: nombre, p_celular: celular });
  if (error) throw error;
}
