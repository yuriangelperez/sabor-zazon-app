import type { ConfiguracionLocal, CotizacionEnvio, Punto, TarifaEnvio } from '@sabor/types';

import { configuracionDesdeRow, type ConfiguracionRow } from './mapeos';
import { asegurarConfiguracion, ESQUEMA, supabase, supabaseConfigurado } from './supabaseClient';

export async function getConfiguracion(): Promise<ConfiguracionLocal> {
  asegurarConfiguracion();
  const { data, error } = await supabase
    .from('configuracion')
    .select('*') // no falla si todavía falta correr la última migración
    .eq('id', 1)
    .single();
  if (error) throw error;
  return configuracionDesdeRow(data as ConfiguracionRow);
}

// Lo que decide la base al crear un pedido: horario, cierre manual y compu
// principal prendida.
export async function getLocalAbierto(): Promise<boolean> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('local_abierto');
  if (error) throw error;
  return data === true;
}

// RF-13: "cerrar la tienda" / volver a recibir pedidos. Al cerrar, la base
// calcula hasta cuándo: la próxima apertura del horario (0004_horarios.sql).
export async function pausarRecepcion(pausado: boolean, mensaje?: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase
    .from('configuracion')
    .update({ pausado, mensaje_pausa: pausado ? (mensaje ?? null) : null })
    .eq('id', 1);
  if (error) throw error;
}

// Horario de atención ("HH:mm"). El local abre y cierra solo con este horario.
export async function guardarHorario(apertura: string, cierre: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase
    .from('configuracion')
    .update({ horario_apertura: apertura, horario_cierre: cierre })
    .eq('id', 1);
  if (error) throw error;
}

// Tarifa del envío por km. Vale para los pedidos que entren desde ahora
// (crear_pedido calcula el costo con la tarifa vigente).
export async function guardarTarifaEnvio(tarifa: TarifaEnvio): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase
    .from('configuracion')
    .update({
      delivery_activo: tarifa.deliveryActivo,
      envio_base: tarifa.envioBase,
      envio_por_km: tarifa.envioPorKm,
      envio_km_maximo: tarifa.envioKmMaximo,
    })
    .eq('id', 1);
  if (error) throw error;
}

// Datos para transferir y propina (solo la dueña, 0011_panel_del_local.sql).
export async function guardarDatosTransferencia(datos: { alias: string; cvu: string; titular: string }): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase
    .from('configuracion')
    .update({
      alias_transferencia: datos.alias.trim() || null,
      cvu: datos.cvu.trim() || null,
      titular_cuenta: datos.titular.trim() || null,
    })
    .eq('id', 1);
  if (error) throw error;
}

export async function guardarPropinaActiva(activa: boolean): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('configuracion').update({ propina_activa: activa }).eq('id', 1);
  if (error) throw error;
}

// Busca la dirección en OpenStreetMap (Edge Function `cotizar-envio`) y
// devuelve la distancia por calle y el costo. Con `ubicacion` (el pin que
// marcó el cliente en el mapa) mide desde ahí en vez de buscar el texto.
// Con `ubicacionDeLaDireccion`, `ubicacion` no es un pin sino el punto donde el
// celular (Google, en Android) encontró la dirección escrita.
export async function cotizarEnvio(
  direccion: string,
  ubicacion?: Punto,
  opciones?: { ubicacionDeLaDireccion?: boolean }
): Promise<CotizacionEnvio> {
  asegurarConfiguracion();
  const { data, error } = await supabase.functions.invoke('cotizar-envio', {
    body: { direccion, ubicacion, ubicacionDeLaDireccion: opciones?.ubicacionDeLaDireccion === true },
  });
  if (error) {
    // El mensaje en castellano viene en el cuerpo de la respuesta.
    const detalle = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detalle?.error ?? 'No pudimos calcular el envío. Probá de nuevo en unos minutos.');
  }
  return data as CotizacionEnvio;
}

// Dónde abrir el mapa del checkout cuando la dirección no se encontró bien:
// la coincidencia más parecida al texto, o null si no hay ninguna.
export async function ubicarAproximado(direccion: string): Promise<Punto | null> {
  asegurarConfiguracion();
  const { data, error } = await supabase.functions.invoke('cotizar-envio', { body: { direccion, soloUbicar: true } });
  if (error) return null;
  return (data as { ubicacion: Punto | null }).ubicacion;
}

export function suscribirConfiguracion(onCambio: () => void): () => void {
  if (!supabaseConfigurado) return () => {};
  const canal = supabase
    .channel(`configuracion-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: ESQUEMA, table: 'configuracion' }, onCambio)
    .subscribe();
  return () => {
    void supabase.removeChannel(canal);
  };
}
