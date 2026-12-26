import { ScrollView, StyleSheet } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, colors, spacing, Text } from '@sabor/ui';
import { MARCAS_EMPANADA } from '@sabor/utils';

import { Contenedor } from '../../components/Contenedor';
import { GuiaEmpanadas } from '../../components/GuiaEmpanadas';

// Se abre desde el WhatsApp del pedido: /empanadas?r=carne,pollo muestra solo
// esas; sin nada, todas.
export default function EmpanadasPantalla() {
  const { r } = useLocalSearchParams<{ r?: string }>();
  const insets = useSafeAreaInsets();
  const pedidas = MARCAS_EMPANADA.filter((m) => r?.split(',').includes(m.id));
  const marcas = pedidas.length ? pedidas : MARCAS_EMPANADA;

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>
      <Stack.Screen options={{ title: 'Tus empanadas' }} />
      <Contenedor style={styles.contenido}>
        <Text style={styles.titulo}>¿Cómo identificar {pedidas.length ? 'tus' : 'nuestras'} empanadas?</Text>
        <Text style={styles.texto}>Mirá los puntos marcados en la masa.</Text>
        <GuiaEmpanadas empanadas={marcas.map((marca) => ({ marca }))} />
        {pedidas.length ? (
          <Button label="Ver todas las empanadas" variante="contorno" onPress={() => router.setParams({ r: '' })} />
        ) : null}
        <Button label="Ir al menú" onPress={() => router.replace('/menu')} />
      </Contenedor>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { maxWidth: 720, gap: spacing.md, paddingTop: spacing.lg },
  titulo: { color: colors.textPrimary, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  texto: { color: colors.textSecondary, fontSize: 15, textAlign: 'center' },
});
