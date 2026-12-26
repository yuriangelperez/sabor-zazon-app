import { useEffect } from 'react';
import { View } from 'react-native';
import { router, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors, useAlRecargar, useFuentesSabor } from '@sabor/ui';

import { BarraApp, RUTAS_CON_BARRA } from '../components/BarraApp';
import { BotonMisPedidos } from '../components/BotonMisPedidos';
import { BotonPedido } from '../components/BotonPedido';
import { Encabezado } from '../components/Encabezado';
import { useCargarStock } from '../hooks/useCargarStock';
import { useEnApp } from '../hooks/useEnApp';
import { registrarServiceWorker } from '../services/serviceWorker';
import { escucharCuenta, useCuentaStore } from '../stores/useCuentaStore';

const HOME = 'index';
const CARRITO = '(shop)/carrito';
// Pantallas donde el botón del carrito no aporta (ya estás pagando o pagaste).
const SIN_CARRITO = [CARRITO, '(shop)/checkout', '(shop)/pedido/[id]', '(shop)/mis-pedidos'];

// Con la dirección escrita a mano en el navegador se explica cómo instalarla.
const RUTAS_SOLO_APP = ['/entrar', '/sellos', '/cuenta'];

export default function RootLayout() {
  const fuentesListas = useFuentesSabor();
  useEffect(registrarServiceWorker, []);
  useCargarStock();

  // La cuenta existe solo en la app instalada; la página no pide ingresar.
  const enApp = useEnApp();
  const ruta = usePathname();
  const conSesion = useCuentaStore((s) => s.conSesion);
  const cuenta = useCuentaStore((s) => s.cuenta);
  const faltaEntrar = conSesion === false || (cuenta != null && !(cuenta.nombre && cuenta.celular));
  useEffect(() => (enApp ? escucharCuenta() : undefined), [enApp]);
  useAlRecargar(() => (enApp ? useCuentaStore.getState().cargar() : undefined));
  useEffect(() => {
    if (enApp && fuentesListas && faltaEntrar && ruta !== '/entrar' && ruta !== '/privacidad') router.replace('/entrar');
    if (!enApp && fuentesListas && RUTAS_SOLO_APP.includes(ruta)) router.replace('/instalar');
  }, [enApp, fuentesListas, faltaEntrar, ruta]);

  if (!fuentesListas || (enApp && conSesion === null)) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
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
                onVolver={enApp && RUTAS_CON_BARRA.includes(ruta) ? undefined : onVolver}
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
        <Stack.Screen name="(shop)/empanadas" options={{ title: 'Tus empanadas' }} />
        <Stack.Screen name="(shop)/privacidad" options={{ title: 'Privacidad' }} />
        <Stack.Screen name="(shop)/entrar" options={{ title: 'Entrar', headerShown: false }} />
        <Stack.Screen name="(shop)/sellos" options={{ title: 'Tus sellos' }} />
        <Stack.Screen name="(shop)/cuenta" options={{ title: 'Tu cuenta' }} />
        <Stack.Screen name="(shop)/instalar" options={{ title: 'Instalar la app' }} />
        <Stack.Screen name="(shop)/mis-pedidos" options={{ title: 'Mis pedidos' }} />
      </Stack>
      {enApp && !faltaEntrar && RUTAS_CON_BARRA.includes(ruta) ? <BarraApp /> : null}
    </View>
  );
}
