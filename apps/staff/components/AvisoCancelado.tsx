import { Pressable, StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Text } from '@sabor/ui';

import { usePedidosEnVivoStore } from '../stores/usePedidosEnVivo';

// Un cliente canceló y el panel está en otra pantalla. En Pedidos ya se ve la
// tarjeta con lo que hay que hacer (Cancelaciones).
export function AvisoCancelado() {
  const numero = usePedidosEnVivoStore((s) => s.ultimoCancelado);
  const hayNuevo = usePedidosEnVivoStore((s) => s.ultimoNuevo != null);
  const descartar = usePedidosEnVivoStore((s) => s.descartarCancelado);
  const enPedidos = usePathname() === '/';
  const insets = useSafeAreaInsets();
  if (numero == null || enPedidos || hayNuevo) return null;
  return (
    <View style={[styles.contenedor, { top: insets.top + 16 }]}>
      <View accessibilityRole="alert" style={styles.aviso}>
        <Text style={styles.titulo}>Cancelaron el pedido #{numero}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver la cancelación del pedido ${numero}`}
          onPress={() => {
            descartar();
            router.navigate('/');
          }}
          style={styles.ver}
        >
          <Text style={styles.verTexto}>Ver</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { position: 'absolute', left: 12, right: 12, alignItems: 'center', pointerEvents: 'box-none' },
  aviso: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingLeft: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: '#1F1315',
    boxShadow: '0px 18px 44px rgba(0,0,0,0.65)',
  },
  titulo: { flex: 1, color: colors.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  ver: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 9, backgroundColor: colors.acento },
  verTexto: { color: '#09090B', fontSize: 15, fontWeight: '700' },
});
