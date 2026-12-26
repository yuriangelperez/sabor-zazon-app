import { Image, StyleSheet, View } from 'react-native';
import type { MiCuenta } from '@sabor/types';
import { colors, radii, Text } from '@sabor/ui';
import { textoFaltanSellos } from '@sabor/utils';

const SELLO = {
  arepa: require('../assets/images/dibujos/sello-arepa.png'),
  tequenos: require('../assets/images/dibujos/sello-tequeno.png'),
};
const HUECO_TEQUENO = require('../assets/images/dibujos/hueco-tequeno.png');

// Tarjeta con un lugar por sello y el premio al final.
export function TarjetaSellos({ cuenta }: { cuenta: MiCuenta }) {
  const { sellos, sellosPorTarjeta, premio } = cuenta;

  return (
    <View
      style={styles.tarjeta}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${sellos} de ${sellosPorTarjeta} sellos. ${textoFaltanSellos(sellos, sellosPorTarjeta, premio)}`}
    >
      {Array.from({ length: sellosPorTarjeta }, (_, i) => {
        const lleno = i < sellos;
        return (
          <View key={i} style={styles.celda}>
            <View style={[styles.lugar, !lleno && premio === 'arepa' && styles.lugarVacio]}>
              {lleno ? (
                <Image source={SELLO[premio]} style={styles.imagen} />
              ) : premio === 'tequenos' ? (
                <Image source={HUECO_TEQUENO} style={styles.imagen} />
              ) : null}
            </View>
          </View>
        );
      })}
      <View style={styles.celda}>
        <View style={[styles.lugar, styles.premio]}>
          <Text style={styles.premioTexto}>{premio === 'arepa' ? 'Arepa' : '6 tequeños'}</Text>
          <Text style={styles.premioTexto}>gratis</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  celda: { width: '33.333%', padding: 8 },
  lugar: { width: '100%', aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  lugarVacio: { borderWidth: 1, borderColor: '#3f3f46' },
  imagen: { width: '100%', height: '100%' },
  premio: { borderWidth: 1, borderColor: colors.acento },
  premioTexto: { color: colors.acento, fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'center' },
});
