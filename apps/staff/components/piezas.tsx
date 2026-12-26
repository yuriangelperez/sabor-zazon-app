import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { acentoAlpha, colors, Text, TextInput } from '@sabor/ui';

import { BORDE_CAMPO, LINEA } from '../constants/panel';

// Piezas sueltas del diseño del panel.

export type Icono = ComponentProps<typeof Ionicons>['name'];

const TONOS = { acento: colors.acento, exito: '#22A35A' };

export function Interruptor({
  valor,
  onCambio,
  etiqueta,
  tono = 'acento',
  apagado = '#71717A',
  disabled,
}: {
  valor: boolean;
  onCambio: (v: boolean) => void;
  etiqueta: string;
  tono?: keyof typeof TONOS;
  apagado?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: valor, disabled }}
      aria-checked={valor}
      disabled={disabled}
      onPress={() => onCambio(!valor)}
      style={styles.interruptor}
    >
      <View style={[styles.pista, { backgroundColor: valor ? TONOS[tono] : apagado }]}>
        <View style={[styles.perilla, valor && { transform: [{ translateX: 26 }] }]} />
      </View>
    </Pressable>
  );
}

// Opción de una lista: con `llena` la elegida va en dorado entero.
export function Opcion({ texto, elegida, onPress, llena }: { texto: string; elegida: boolean; onPress: () => void; llena?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: elegida }}
      aria-pressed={elegida}
      onPress={onPress}
      style={[
        styles.opcion,
        llena && styles.opcionLlena,
        elegida && { borderColor: colors.acento, backgroundColor: llena ? colors.acento : acentoAlpha(0.12) },
      ]}
    >
      <Text
        style={[
          styles.opcionTexto,
          llena && { color: colors.textSecondary },
          elegida && { color: llena ? '#09090B' : colors.acento },
        ]}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

export function Campo({
  etiqueta,
  estilo,
  style,
  ...props
}: TextInputProps & { etiqueta: string; estilo?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 6, minWidth: 0 }, estilo]}>
      <Text style={piezas.etiqueta}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        placeholderTextColor={colors.textMuted}
        {...props}
        style={[piezas.campo, props.multiline && styles.multilinea, style]}
      />
    </View>
  );
}

export function Enlace({
  texto,
  icono,
  despues,
  onPress,
  rol = 'button',
}: {
  texto: string;
  icono?: Icono;
  despues?: Icono;
  onPress: () => void;
  rol?: 'button' | 'link';
}) {
  return (
    <Pressable accessibilityRole={rol} accessibilityLabel={texto} onPress={onPress} hitSlop={10} style={styles.enlace}>
      {icono ? <Ionicons name={icono} size={18} color={colors.acento} /> : null}
      <Text style={styles.enlaceTexto}>{texto}</Text>
      {despues ? <Ionicons name={despues} size={16} color={colors.acento} /> : null}
    </Pressable>
  );
}

// Botón de borde gris, para lo que acompaña a la acción principal.
export function BotonNeutro({ texto, icono, onPress }: { texto: string; icono: Icono; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={texto}
      onPress={onPress}
      style={({ pressed }) => [styles.neutro, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name={icono} size={19} color={colors.textPrimary} />
      <Text style={styles.neutroTexto}>{texto}</Text>
    </Pressable>
  );
}

/** Barra de cuánto queda: `parte` va de 0 a 1. */
export function Nivel({ parte, poco, agotado }: { parte: number; poco?: boolean; agotado?: boolean }) {
  return (
    <View style={[styles.nivel, { backgroundColor: agotado ? '#3A1A1A' : poco ? '#3B251C' : '#3A3220' }]}>
      <View
        style={{
          width: `${Math.min(1, Math.max(0, parte)) * 100}%`,
          height: 8,
          borderRadius: 4,
          backgroundColor: agotado ? '#D03B3B' : poco ? '#EC835A' : colors.acento,
        }}
      />
    </View>
  );
}

// Tabla sencilla; `anchos` son las proporciones de cada columna.
export function Tabla({ cabeza, filas, anchos }: { cabeza: string[]; filas: { id: string | number; celdas: ReactNode[] }[]; anchos: number[] }) {
  return (
    <View>
      <View style={styles.renglon}>
        {cabeza.map((c, i) => (
          <Text key={c} style={[piezas.ayuda, { flex: anchos[i] }]}>
            {c}
          </Text>
        ))}
      </View>
      {filas.map((f) => (
        <View key={f.id} style={[styles.renglon, styles.renglonLinea]}>
          {f.celdas.map((c, i) => (
            <Text key={i} style={[piezas.texto, { flex: anchos[i], minWidth: 0 }]}>
              {c}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

// Estilos que se repiten en las pantallas del panel.
export const piezas = StyleSheet.create({
  tarjeta: { backgroundColor: colors.surface, borderWidth: 1, borderColor: LINEA, borderRadius: 12 },
  texto: { color: colors.textPrimary, fontSize: 14, lineHeight: 21 },
  fuerte: { color: colors.textPrimary, fontSize: 14, lineHeight: 21, fontWeight: '700' },
  ayuda: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
  intro: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, maxWidth: 640 },
  error: { color: '#F2A29A', fontSize: 14, lineHeight: 20 },
  exito: { color: '#5CC98A', fontSize: 14, fontWeight: '600' },
  etiqueta: { color: colors.textSecondary, fontSize: 13, fontWeight: '500' },
  campo: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDE_CAMPO,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontSize: 16,
  },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  linea: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  dosBotones: { flexDirection: 'row', gap: 8 },
  medio: { flex: 1, minHeight: 48, paddingVertical: 8, paddingHorizontal: 8 },
  recuadro: {
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: acentoAlpha(0.4),
    backgroundColor: acentoAlpha(0.06),
  },
});

const styles = StyleSheet.create({
  interruptor: { width: 56, height: 44, justifyContent: 'center', flexShrink: 0 },
  pista: { width: 56, height: 30, padding: 4, borderRadius: 15 },
  perilla: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#09090B' },
  opcion: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDE_CAMPO,
    backgroundColor: colors.background,
  },
  opcionLlena: { borderColor: LINEA, backgroundColor: colors.surface },
  opcionTexto: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  multilinea: { minHeight: 76, paddingVertical: 11, lineHeight: 24, textAlignVertical: 'top' },
  enlace: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  enlaceTexto: { color: colors.acento, fontSize: 14, fontWeight: '600' },
  neutro: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDE_CAMPO,
  },
  neutroTexto: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  nivel: { height: 8, borderRadius: 4, overflow: 'hidden' },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  renglonLinea: { borderTopWidth: 1, borderTopColor: LINEA },
});
