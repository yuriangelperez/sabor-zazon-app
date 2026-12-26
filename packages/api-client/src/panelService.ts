import type {
  AvisoAutomatico,
  MovimientoRelleno,
  NumerosTablero,
  Promociones,
  PublicoPromocion,
  RellenoLocal,
  Rendimiento,
} from '@sabor/types';

import { asegurarConfiguracion, ESQUEMA, supabase, supabaseConfigurado } from './supabaseClient';

// Panel del local (migración 0011): rellenos, tablero y promociones.

// ---------------------------------------------------------------------------
// Rellenos
// ---------------------------------------------------------------------------
export async function getRellenos(): Promise<{ rellenos: RellenoLocal[]; rendimientos: Rendimiento[] }> {
  asegurarConfiguracion();
  const [r, n] = await Promise.all([
    supabase.from('rellenos').select('*').order('orden'),
    supabase.from('rendimientos').select('*').order('producto_id'),
  ]);
  if (r.error) throw r.error;
  if (n.error) throw n.error;
  return {
    rellenos: r.data.map((x) => ({
      id: x.id,
      nombre: x.nombre,
      unidad: x.unidad,
      cantidad: x.cantidad == null ? null : Number(x.cantidad),
      avisarCon: Number(x.avisar_con),
      revisado: x.revisado,
      agotadoSolo: x.agotado_solo,
    })),
    rendimientos: n.data.map((x) => ({ rellenoId: x.relleno_id, productoId: x.producto_id, valor: Number(x.valor) })),
  };
}

export async function getMovimientosRellenos(desde: Date): Promise<MovimientoRelleno[]> {
  asegurarConfiguracion();
  const { data, error } = await supabase
    .from('movimientos_rellenos')
    .select('id, relleno_id, cambio, quedaron, pedido_numero, pedidosya_numero, costo_id, creado_en')
    .gte('creado_en', desde.toISOString())
    .order('id', { ascending: false });
  if (error) throw error;
  return data.map((x) => ({
    id: x.id,
    rellenoId: x.relleno_id,
    cambio: Number(x.cambio),
    quedaron: Number(x.quedaron),
    pedidoNumero: x.pedido_numero,
    pedidosYaNumero: x.pedidosya_numero,
    costoId: x.costo_id,
    creadoEn: x.creado_en,
  }));
}

/** Lo que hay ahora, contado por el local. La base anota cuánto se gastó o se agregó. */
export async function contarRelleno(id: string, cantidad: number): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('contar_relleno', { p_id: id, p_cantidad: cantidad });
  if (error) throw error;
}

export async function guardarAvisarCon(id: string, avisarCon: number): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('rellenos').update({ avisar_con: avisarCon }).eq('id', id);
  if (error) throw error;
}

/** Cambia cuánto rinde un relleno. Desde ahí deja de figurar como estimación. */
export async function guardarRendimientos(rellenoId: string, valores: Record<string, number>): Promise<void> {
  asegurarConfiguracion();
  const cambios = await Promise.all(
    Object.entries(valores).map(([productoId, valor]) =>
      supabase.from('rendimientos').update({ valor }).eq('relleno_id', rellenoId).eq('producto_id', productoId)
    )
  );
  const fallo = cambios.find((c) => c.error);
  if (fallo?.error) throw fallo.error;
  const { error } = await supabase.from('rellenos').update({ revisado: true }).eq('id', rellenoId);
  if (error) throw error;
}

export function suscribirRellenos(onCambio: () => void): () => void {
  if (!supabaseConfigurado) return () => {};
  const canal = supabase
    .channel(`rellenos-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: ESQUEMA, table: 'rellenos' }, onCambio)
    .subscribe();
  return () => {
    void supabase.removeChannel(canal);
  };
}

// ---------------------------------------------------------------------------
// Tablero y promociones (solo la dueña)
// ---------------------------------------------------------------------------
// La función devuelve en `ventas` todo lo cobrado; acá se le sacan el envío y la propina.
export async function getTablero(desde: Date, hasta: Date, por: 'hora' | 'dia'): Promise<NumerosTablero> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('tablero', {
    p_desde: desde.toISOString(),
    p_hasta: hasta.toISOString(),
    p_por: por,
  });
  if (error) throw error;
  const n = data as Omit<NumerosTablero, 'cobrado'>;
  const sinExtras = (x: { ventas: number; envios: number; propinas: number }) => x.ventas - x.envios - x.propinas;
  return { ...n, cobrado: n.ventas, ventas: sinExtras(n), serie: n.serie.map((s) => ({ ...s, ventas: sinExtras(s) })) };
}

export async function getPromociones(): Promise<Promociones> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('ver_promociones');
  if (error) throw error;
  return data as Promociones;
}

/** Manda la promoción ahora. Devuelve a cuántas personas. */
export async function lanzarPromocion(titulo: string, texto: string, destino: PublicoPromocion): Promise<number> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('lanzar_promocion', { p_titulo: titulo, p_texto: texto, p_destino: destino });
  if (error) throw error;
  return data as number;
}

export async function getAvisosAutomaticos(): Promise<AvisoAutomatico[]> {
  asegurarConfiguracion();
  const { data, error } = await supabase
    .from('avisos_automaticos')
    .select('id, nombre, dias, titulo, texto, activo')
    .order('orden');
  if (error) throw error;
  return data as AvisoAutomatico[];
}

export async function guardarAvisoAutomatico({ id, ...cambios }: Pick<AvisoAutomatico, 'id'> & Partial<AvisoAutomatico>): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('avisos_automaticos').update(cambios).eq('id', id);
  if (error) throw error;
}
