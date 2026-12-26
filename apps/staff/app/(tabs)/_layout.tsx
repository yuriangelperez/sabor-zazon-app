import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Tabs } from 'expo-router';
import { colors } from '@sabor/ui';

import { AvisoActualizacion } from '../../components/AvisoActualizacion';
import { AvisoCancelado } from '../../components/AvisoCancelado';
import { AvisoNuevoPedido } from '../../components/AvisoNuevoPedido';
import { BarraPanel } from '../../components/BarraPanel';
import { CabezalPanel } from '../../components/CabezalPanel';
import { ANCHO_BARRA_LATERAL } from '../../constants/panel';
import { useLatidoCompuPrincipal } from '../../services/compuPrincipal';
import { activarAvisos, useAbrirPedidosAlTocarAviso } from '../../services/notificaciones';
import { useLocalEnVivo } from '../../stores/useLocalStore';
import { usePedidosEnVivo } from '../../stores/usePedidosEnVivo';
import { useRellenosEnVivo } from '../../stores/useRellenosStore';
import { useSesionStore } from '../../stores/useSesionStore';

export default function TabsLayout() {
  usePedidosEnVivo();
  useRellenosEnVivo();
  useLocalEnVivo();
  useLatidoCompuPrincipal();

  // Push de pedidos nuevos: registra este celular y, al tocar un aviso,
  // abre la pestaña de pedidos.
  useAbrirPedidosAlTocarAviso();
  useEffect(() => {
    void activarAvisos();
  }, []);

  const { width } = useWindowDimensions();
  const lateral = width >= ANCHO_BARRA_LATERAL;
  const esDuena = useSesionStore((s) => s.perfil?.rol === 'dueña');

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        tabBar={(props) => <BarraPanel {...props} lateral={lateral} />}
        screenOptions={{
          tabBarPosition: lateral ? 'left' : 'bottom',
          header: ({ options }) => <CabezalPanel titulo={options.title} />,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Pedidos' }} />
        <Tabs.Screen name="menu" options={{ title: 'Menú' }} />
        <Tabs.Screen name="rellenos" options={{ title: 'Rellenos' }} />
        <Tabs.Screen name="ajustes" options={{ title: 'Ajustes' }} />
        {/* Las ventas y las promociones son solo de la dueña; la base tampoco se las da a recepción. */}
        <Tabs.Protected guard={esDuena}>
          <Tabs.Screen name="tablero" options={{ title: 'Tablero' }} />
          <Tabs.Screen name="costos" options={{ title: 'Costos' }} />
          <Tabs.Screen name="promociones" options={{ title: 'Promociones' }} />
          <Tabs.Screen name="resumen" options={{ title: 'Historial de pedidos' }} />
          <Tabs.Screen name="pedidosya" options={{ title: 'PedidosYa' }} />
        </Tabs.Protected>
      </Tabs>
      <AvisoActualizacion />
      <AvisoCancelado />
      <AvisoNuevoPedido />
    </View>
  );
}
