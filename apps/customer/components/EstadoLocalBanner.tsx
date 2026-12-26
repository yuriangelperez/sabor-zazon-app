import { StyleSheet, View } from 'react-native';
import { colors, spacing, Text } from '@sabor/ui';
import { describirMomento, localAbierto, pausaVigente } from '@sabor/utils';

import { useLocal } from '../hooks/useLocal';

// RF-07: aviso de local cerrado antes y durante la compra. Contempla el
// horario y la pausa manual de recepción (RF-13), en tiempo real.
export function EstadoLocalBanner() {
  const { config, abierto } = useLocal();
  if (!config || abierto) return null;

  const vuelve = config.pausadoHasta ? ` Volvemos a tomar pedidos ${describirMomento(config.pausadoHasta)}.` : '';
  const texto = pausaVigente(config)
    ? `${config.mensajePausa ?? 'En este momento no estamos tomando pedidos.'}${vuelve}`
    : localAbierto(config)
      ? // En horario y sin cierre manual: la compu principal del local está apagada.
        'El local está cerrado por el momento. Podés armar tu pedido y confirmarlo cuando volvamos.'
      : `El local está cerrado. Abrimos de ${config.horarioApertura} a ${config.horarioCierre}. Podés armar tu pedido y confirmarlo cuando abramos.`;

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.texto}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#1c1414',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(242,162,154,0.4)',
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
  },
  texto: { color: colors.textPrimary, textAlign: 'center', fontWeight: '600', fontSize: 14, lineHeight: 21 },
});
