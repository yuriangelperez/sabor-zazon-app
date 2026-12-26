import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Pedido } from '@sabor/types';
import { Button, colors, Text } from '@sabor/ui';
import { formatPrice } from '@sabor/utils';

import { MAL } from '../constants/panel';
import { avisarCliente } from '../services/compartirDelivery';
import { usePedidosEnVivoStore } from '../stores/usePedidosEnVivo';
import { BotonNeutro, piezas } from './piezas';

function queHacer(p: Pedido): string {
  const freno = p.listoEn ? 'Ya estaba listo.' : p.aceptadoEn ? 'Estaba en preparación: no lo sigan haciendo.' : 'Todavía no lo habían aceptado.';
  if (!p.devolver) return `${freno} No hay nada para devolver.`;
  const monto = formatPrice(p.devolver);
  if (p.metodoPago !== 'billetera_virtual_alias') return `${freno} Devolvele ${monto} desde Mercado Pago.`;
  return p.transferencia === 'avisada' ? `${freno} Si te llegó su transferencia, devolvele ${monto}.` : `${freno} Devolvele ${monto} por transferencia.`;
}

// Pedidos que canceló el cliente. Quedan acá hasta que alguien del local los da
// por vistos, porque ya no están en ninguna columna y puede haber plata para devolver.
export function Cancelaciones() {
  const cancelados = usePedidosEnVivoStore((s) => s.cancelados);
  const vista = usePedidosEnVivoStore((s) => s.cancelacionVista);
  if (cancelados.length === 0) return null;
  return (
    <View style={styles.lista}>
      {cancelados.map((p) => (
        <View key={p.id} accessibilityRole="alert" style={styles.caja}>
          <View style={styles.texto}>
            <Ionicons name="close-circle-outline" size={22} color={MAL} />
            <View style={{ flex: 1 }}>
              <Text style={piezas.fuerte}>
                {p.nombreCliente} canceló el pedido #{p.numero}
              </Text>
              <Text style={piezas.ayuda}>{queHacer(p)}</Text>
            </View>
          </View>
          <View style={styles.botones}>
            <View style={styles.boton}>
              <BotonNeutro icono="logo-whatsapp" texto="Escribirle" onPress={() => void avisarCliente(p)} />
            </View>
            <Button label={p.devolver ? 'Ya está resuelto' : 'Entendido'} chico onPress={() => void vista(p.id)} style={styles.boton} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lista: { gap: 10, paddingBottom: 12 },
  caja: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: '#1F1315',
  },
  texto: { flexGrow: 1, flexBasis: 260, flexDirection: 'row', gap: 10 },
  botones: { flexGrow: 1, maxWidth: 360, flexDirection: 'row', gap: 10 },
  boton: { flex: 1 },
});
