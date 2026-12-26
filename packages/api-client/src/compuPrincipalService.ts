import type { CompuPrincipal } from '@sabor/types';

import { asegurarConfiguracion, supabase } from './supabaseClient';

// El local solo recibe pedidos con la compu principal prendida
// (ver supabase/migrations/0007_compu_principal.sql).

// Devuelve false si este dispositivo ya no es el principal.
export async function latir(dispositivo: string): Promise<boolean> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('latir', { p_dispositivo: dispositivo });
  if (error) throw error;
  return data === true;
}

export async function elegirCompuPrincipal(dispositivo: string, nombre: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('elegir_compu_principal', { p_dispositivo: dispositivo, p_nombre: nombre });
  if (error) throw error;
}

export async function quitarCompuPrincipal(): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('quitar_compu_principal');
  if (error) throw error;
}

// null: no hay ninguna elegida (el local depende solo del horario y del cierre manual).
export async function getCompuPrincipal(dispositivo: string | null): Promise<CompuPrincipal | null> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('estado_compu_principal', { p_dispositivo: dispositivo });
  if (error) throw error;
  return data as CompuPrincipal | null;
}
