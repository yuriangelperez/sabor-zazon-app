import type { AjustesCostos, DatosCostos, InsumoPropio, NuevoRegistroCosto, VentasParaCostos } from '@sabor/types';

import { asegurarConfiguracion, supabase } from './supabaseClient';

// Costos del local (migración 0014). Solo la dueña.

export async function getCostos(): Promise<DatosCostos> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('ver_costos');
  if (error) throw error;
  return data as DatosCostos;
}

export async function getVentasParaCostos(desde: Date, hasta: Date): Promise<VentasParaCostos> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('ventas_para_costos', { p_desde: desde.toISOString(), p_hasta: hasta.toISOString() });
  if (error) throw error;
  return data as VentasParaCostos;
}

/** Guarda una compra, un costo, una preparación o un conteo. Las dos que mueven comida actualizan Rellenos. */
export async function registrarCosto(r: NuevoRegistroCosto): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('registrar_costo', {
    p_tipo: r.tipo,
    p_detalle: r.detalle,
    p_lugar: r.lugar ?? null,
    p_prepara: r.prepara ?? null,
    p_salio: r.salio ?? null,
    p_mueve_stock: r.mueveStock ?? true,
  });
  if (error) throw error;
}

export async function borrarCosto(id: number): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('borrar_costo', { p_id: id });
  if (error) throw error;
}

export async function agregarInsumo(insumo: InsumoPropio): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('costos_insumos').insert(insumo);
  if (error) throw error;
}

export async function guardarAjustesCostos(a: AjustesCostos): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase
    .from('costos_ajustes')
    .update({ gastos_fijos: a.gastosFijos, ventas_mes: a.ventasMes, comision: a.comision, ganancia: a.ganancia })
    .eq('id', 1);
  if (error) throw error;
}

export async function guardarPrecioPedidosYa(productoId: string, precio: number): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('precios_pedidosya').upsert({ producto_id: productoId, precio });
  if (error) throw error;
}
