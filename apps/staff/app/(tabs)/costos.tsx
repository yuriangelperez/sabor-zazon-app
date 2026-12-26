import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { DatosCostos, Producto } from '@sabor/types';
import { getCostos, getProductos, mensajeError, registrarCosto } from '@sabor/api-client';
import { colors, Recargar, spacing, Text, useAlRecargar } from '@sabor/ui';
import { calcularCostos } from '@sabor/utils';

import { Compras } from '../../components/costos/Compras';
import type { PestanaCostos } from '../../components/costos/comun';
import { Precios } from '../../components/costos/Precios';
import { Preparar } from '../../components/costos/Preparar';
import { Resumen } from '../../components/costos/Resumen';
import { Stock } from '../../components/costos/Stock';
import { piezas } from '../../components/piezas';
import { LINEA, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';

const PESTANAS: { id: PestanaCostos; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'stock', label: 'Stock' },
  { id: 'compras', label: 'Compras' },
  { id: 'preparar', label: 'Preparar' },
  { id: 'precios', label: 'Precios' },
];

// Solo la dueña: cuánto cuesta cada cosa, a cuánto venderla y cómo va el negocio.
export default function Costos() {
  const { contenido, angosta } = usePagina();
  const { rellenos, rendimientos } = useRellenosStore();
  const [pestana, setPestana] = useState<PestanaCostos>('resumen');
  const [soloCosto, setSoloCosto] = useState(false);
  const [datos, setDatos] = useState<DatosCostos | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const lista = useRef<ScrollView>(null);

  const recargar = useCallback(async () => setDatos(await getCostos()), []);
  // Al volver de Menú o de PedidosYa los precios y las ventas pueden ser otros.
  const [visita, setVisita] = useState(0);
  useFocusEffect(useCallback(() => setVisita((n) => n + 1), []));
  useEffect(() => {
    if (!visita) return;
    let vigente = true;
    Promise.all([getCostos(), getProductos()])
      .then(([d, p]) => {
        if (!vigente) return;
        setDatos(d);
        setProductos(p);
        setError(null);
      })
      .catch((err) => vigente && setError(mensajeError(err)));
    return () => {
      vigente = false;
    };
  }, [visita]);

  // Lo escrito sin guardar vive en cada pestaña: traer los datos no lo toca.
  useAlRecargar(async () => {
    try {
      const [d, p] = await Promise.all([getCostos(), getProductos()]);
      setDatos(d);
      setProductos(p);
      setError(null);
    } catch (err) {
      setError(mensajeError(err));
    }
  });

  const calculo = useMemo(() => (datos ? calcularCostos(datos, productos, rellenos, rendimientos) : null), [datos, productos, rellenos, rendimientos]);

  const irA = (p: PestanaCostos, solo = false) => {
    setPestana(p);
    setSoloCosto(solo);
    lista.current?.scrollTo({ y: 0, animated: false });
  };

  const props = datos && calculo ? { datos, calculo, productos, recargar, registrar: registrarCosto, irA } : null;
  return (
    <ScrollView
      ref={lista}
      style={styles.pantalla}
      contentContainerStyle={contenido}
      keyboardShouldPersistTaps="handled"
      refreshControl={<Recargar />}
    >
      <View style={styles.pestanas} accessibilityRole="tablist">
        {PESTANAS.map((x) => (
          <Pressable
            key={x.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: pestana === x.id }}
            onPress={() => irA(x.id)}
            style={[styles.pestana, pestana === x.id && { backgroundColor: colors.acento }]}
          >
            <Text style={[styles.pestanaTexto, angosta && { fontSize: 13 }, pestana === x.id && { color: colors.sobreAcento }]} numberOfLines={1}>
              {x.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text style={piezas.error}>{error}</Text> : null}
      {!props ? (
        error ? null : <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.lg }} />
      ) : pestana === 'resumen' ? (
        <Resumen key={visita} {...props} />
      ) : pestana === 'stock' ? (
        <Stock {...props} />
      ) : pestana === 'compras' ? (
        <Compras {...props} soloCosto={soloCosto} setSoloCosto={setSoloCosto} />
      ) : pestana === 'preparar' ? (
        <Preparar {...props} />
      ) : (
        <Precios {...props} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  pestanas: { flexDirection: 'row', gap: 2, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: LINEA, backgroundColor: colors.surface },
  pestana: { flex: 1, minHeight: 44, minWidth: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  pestanaTexto: { color: colors.textSecondary, fontSize: 15, fontWeight: '600' },
});
