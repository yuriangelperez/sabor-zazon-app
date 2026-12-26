import { useEffect } from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors, useFuentesSabor } from '@sabor/ui';

import { BotonMisPedidos } from '../components/BotonMisPedidos';
import { BotonPedido } from '../components/BotonPedido';
import { Encabezado } from '../components/Encabezado';
import { registrarServiceWorker } from '../services/serviceWorker';

const HOME = 'index';
const CARRITO = '(shop)/carrito';
// Pantallas donde el botón del carrito no aporta (ya estás pagando o pagaste).
const SIN_CARRITO = [CARRITO, '(shop)/checkout', '(shop)/pedido/[id]', '(shop)/mis-pedidos'];

export default function RootLayout() {
  const fuentesListas = useFuentesSabor();
  useEffect(registrarServiceWorker, []);

  if (!fuentesListas) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          header: ({ options, back, navigation, route }) => {
            // Si se entró directo por un link (ej. desde la landing a un
            // producto) no hay historial: "volver" lleva al home.
            const onVolver = back ? navigation.goBack : () => router.replace('/');

            return (
              <Encabezado
                titulo={options.title}
                onVolver={onVolver}
                derecha={
                  SIN_CARRITO.includes(route.name) ? undefined : (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <BotonMisPedidos />
                      <BotonPedido />
                    </View>
                  )
                }
              />
            );
          },
        }}
      >
        <Stack.Screen name={HOME} options={{ title: 'Sabor y Sazón', headerShown: false }} />
        <Stack.Screen name="(shop)/menu/index" options={{ title: 'Menú' }} />
        <Stack.Screen name="(shop)/producto/[id]" options={{ title: '' }} />
        <Stack.Screen name={CARRITO} options={{ title: 'Tu pedido' }} />
        <Stack.Screen name="(shop)/checkout" options={{ title: 'Finalizar pedido' }} />
        <Stack.Screen name="(shop)/pedido/[id]" options={{ title: 'Tu pedido' }} />
        <Stack.Screen name="(shop)/instalar" options={{ title: 'Instalar la app' }} />
        <Stack.Screen name="(shop)/mis-pedidos" options={{ title: 'Mis pedidos' }} />
      </Stack>
    </>
  );
}
