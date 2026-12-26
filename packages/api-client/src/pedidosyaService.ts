import type { NumerosPedidosYa, PedidoInformePedidosYa, ResultadoImportacion } from '@sabor/types';

import { asegurarConfiguracion, supabase } from './supabaseClient';

// Pedidos de PedidosYa (migración 0013). Solo la dueña.

export async function getPedidosYa(desde: Date, hasta: Date): Promise<NumerosPedidosYa> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('ver_pedidosya', { p_desde: desde.toISOString(), p_hasta: hasta.toISOString() });
  if (error) throw error;
  return data as NumerosPedidosYa;
}

/** Qué producto del menú es cada nombre de PedidosYa; '' si no usa rellenos. */
export async function getNombresPedidosYa(): Promise<Record<string, string>> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('nombres_pedidosya');
  if (error) throw error;
  return data as Record<string, string>;
}

/** Guarda los pedidos del informe y descuenta los rellenos de los que faltaban. */
export async function importarPedidosYa(
  pedidos: PedidoInformePedidosYa[],
  nombresNuevos: Record<string, string>
): Promise<ResultadoImportacion> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('importar_pedidosya', { p_pedidos: pedidos, p_nombres: nombresNuevos });
  if (error) throw error;
  return data as ResultadoImportacion;
}
