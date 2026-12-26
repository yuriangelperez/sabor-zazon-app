import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DatosCostos, NuevoRegistroCosto, Producto, RegistroCosto } from '@sabor/types';
import { mensajeError } from '@sabor/api-client';
import { colors, Text, TextInput } from '@sabor/ui';
import type { Calculadora } from '@sabor/utils';

import { LINEA, MAL } from '../../constants/panel';
import { piezas } from '../piezas';

// Lo que comparten las pestañas de Costos.

export type PestanaCostos = 'resumen' | 'stock' | 'compras' | 'preparar' | 'precios';

export interface PropsCostos {
  datos: DatosCostos;
  calculo: Calculadora;
  productos: Producto[];
  /** Vuelve a traer todo lo cargado. */
  recargar: () => Promise<void>;
  registrar: (r: NuevoRegistroCosto) => Promise<void>;
  irA: (pestana: PestanaCostos, soloCosto?: boolean) => void;
}

/** Para los botones que guardan: uno por vez, y el error queda a la vista. */
export function useGuardado() {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null);
  const ejecutar = async (accion: () => Promise<unknown>, listo: string) => {
    if (ocupado) return false;
    setOcupado(true);
    setAviso(null);
    try {
      await accion();
      setAviso({ texto: listo, mal: false });
      return true;
    } catch (err) {
      setAviso({ texto: mensajeError(err, 'No se pudo guardar.'), mal: true });
      return false;
    } finally {
      setOcupado(false);
    }
  };
  const avisar = (texto: string) => setAviso({ texto, mal: true });
  return { ocupado, aviso, ejecutar, avisar, limpiar: () => setAviso(null) };
}

export function Aviso({ aviso }: { aviso: { texto: string; mal: boolean } | null }) {
  if (!aviso) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={aviso.mal ? piezas.error : piezas.exito}>
      {aviso.texto}
    </Text>
  );
}

export function Renglon({
  nombre,
  detalle,
  valor,
  color,
  linea = true,
}: {
  nombre: string;
  detalle?: string;
  valor: string;
  color?: string;
  linea?: boolean;
}) {
  return (
    <View style={[styles.renglon, linea && styles.linea]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={piezas.texto}>{nombre}</Text>
        {detalle ? <Text style={styles.chico}>{detalle}</Text> : null}
      </View>
      <Text style={[piezas.fuerte, { textAlign: 'right', flexShrink: 0 }, color ? { color } : null]}>{valor}</Text>
    </View>
  );
}

// Campo sin etiqueta a la vista: la lleva la fila.
export function CampoFila({ etiqueta, valor, onCambio, ancho, ayuda, monto }: {
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  ancho: number;
  ayuda?: string;
  monto?: boolean;
}) {
  return (
    <TextInput
      accessibilityLabel={etiqueta}
      value={valor}
      onChangeText={onCambio}
      keyboardType={monto ? 'number-pad' : 'decimal-pad'}
      maxLength={monto ? 11 : 8}
      placeholder={ayuda}
      placeholderTextColor={colors.textMuted}
      style={[piezas.campo, { width: ancho, paddingHorizontal: 10 }]}
    />
  );
}

export function BotonIcono({ icono, etiqueta, onPress }: { icono: 'close' | 'trash-outline'; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} onPress={onPress} style={styles.icono}>
      <Ionicons name={icono} size={19} color={colors.textSecondary} />
    </Pressable>
  );
}

export const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
};

// Una carga anterior. Borrar pide confirmación en la misma fila.
export function FilaRegistro({
  titulo,
  detalle,
  valor,
  registro,
  primera,
  onBorrar,
}: {
  titulo: string;
  detalle: string;
  valor?: string;
  registro: RegistroCosto;
  primera: boolean;
  onBorrar: (id: number) => Promise<void>;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const borrar = async () => {
    setBorrando(true);
    try {
      await onBorrar(registro.id);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo borrar.'));
      setBorrando(false);
    }
  };
  return (
    <View style={!primera && styles.linea}>
      <View style={styles.renglon}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={piezas.texto}>{titulo}</Text>
          <Text style={styles.chico}>{detalle}</Text>
        </View>
        {valor ? <Text style={piezas.fuerte}>{valor}</Text> : null}
        <BotonIcono icono="trash-outline" etiqueta={`Borrar ${titulo}`} onPress={() => setConfirmar(!confirmar)} />
      </View>
      {confirmar ? (
        <View style={styles.confirmar}>
          <Text style={[piezas.ayuda, { flex: 1 }]}>
            {error ?? (registro.mueveStock ? '¿Borrar? También se deshace lo que movió en el stock.' : '¿Borrar?')}
          </Text>
          <Pressable accessibilityRole="button" disabled={borrando} onPress={() => void borrar()} style={styles.borrar}>
            <Text style={{ color: MAL, fontSize: 14, fontWeight: '700' }}>{borrando ? '…' : 'Borrar'}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  linea: { borderTopWidth: 1, borderTopColor: LINEA, paddingTop: 12 },
  chico: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  icono: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  confirmar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 4 },
  borrar: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
});
