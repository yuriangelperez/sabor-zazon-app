import { StyleSheet, View } from 'react-native';
import type { MarcaEmpanada } from '@sabor/utils';
import { colors, spacing, Text } from '@sabor/ui';

const ANCHO = 116;
const PUNTO = 11;

function DibujoEmpanada({ puntos }: Pick<MarcaEmpanada, 'puntos'>) {
  return (
    <View style={styles.empanada} accessible={false}>
      {puntos.map(([x, y]) => (
        <View
          key={`${x}-${y}`}
          style={[styles.punto, { left: (ANCHO * x) / 100 - PUNTO / 2, top: (ANCHO * y) / 200 - PUNTO / 2 }]}
        />
      ))}
    </View>
  );
}

/** El dibujo de cada empanada con los puntos que la distinguen. */
export function GuiaEmpanadas({ empanadas }: { empanadas: { marca: MarcaEmpanada; cantidad?: number }[] }) {
  return (
    <View style={styles.guia}>
      {empanadas.map(({ marca, cantidad }) => (
        <View
          key={marca.id}
          style={styles.caso}
          accessible
          accessibilityLabel={`${marca.nombre}${marca.lleva ? `, ${marca.lleva}` : ''}: ${marca.explicacion}`}
        >
          <DibujoEmpanada puntos={marca.puntos} />
          <Text style={styles.nombre}>
            {cantidad ? `${cantidad}× ` : ''}
            {marca.nombre}
          </Text>
          {marca.lleva ? <Text style={styles.lleva}>{marca.lleva}</Text> : null}
          <Text style={styles.explicacion}>{marca.explicacion}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  guia: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.lg, paddingVertical: spacing.sm },
  caso: { width: 136, alignItems: 'center' },
  empanada: {
    width: ANCHO,
    height: ANCHO / 2,
    borderTopLeftRadius: ANCHO / 2,
    borderTopRightRadius: ANCHO / 2,
    backgroundColor: colors.acento,
    marginBottom: spacing.sm,
  },
  punto: { position: 'absolute', width: PUNTO, height: PUNTO, borderRadius: PUNTO / 2, backgroundColor: colors.background },
  nombre: { color: colors.textPrimary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  lleva: { color: colors.textSecondary, fontSize: 13, textAlign: 'center' },
  explicacion: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
});
