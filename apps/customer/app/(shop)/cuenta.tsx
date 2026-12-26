import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { guardarMisDatos, mensajeError } from '@sabor/api-client';
import { Button, colors, radii, Recargar, spacing, Text, TextInput } from '@sabor/ui';

import { AjustesAvisos } from '../../components/AjustesAvisos';
import { useCuentaStore } from '../../stores/useCuentaStore';
import { usePedidosStore } from '../../stores/usePedidosStore';

export default function Cuenta() {
  const { cuenta, cargar, salir } = useCuentaStore();
  const { direcciones, quitarDireccion } = usePedidosStore();
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState('');
  const [celular, setCelular] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!cuenta) return <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.xl }} />;

  const editar = () => {
    setNombre(cuenta.nombre ?? '');
    setCelular(cuenta.celular ?? '');
    setError(null);
    setEditando(true);
  };

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await guardarMisDatos(nombre, celular);
      await cargar();
      setEditando(false);
    } catch (err) {
      setError(mensajeError(err, 'No pudimos guardar tus datos.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <ScrollView
      style={styles.pantalla}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
      refreshControl={<Recargar />}
    >
      <View style={styles.tarjeta}>
        {editando ? (
          <>
            <TextInput value={nombre} onChangeText={setNombre} accessibilityLabel="Tu nombre" autoComplete="name" style={styles.input} />
            <TextInput
              value={celular}
              onChangeText={setCelular}
              accessibilityLabel="Tu celular"
              autoComplete="tel"
              keyboardType="phone-pad"
              style={styles.input}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.fila}>
              <Button label="Cancelar" variante="contorno" onPress={() => setEditando(false)} style={styles.mitad} />
              <Button label={guardando ? 'Guardando…' : 'Guardar'} onPress={() => void guardar()} disabled={guardando} style={styles.mitad} />
            </View>
          </>
        ) : (
          <View style={styles.fila}>
            <View style={{ flex: 1 }}>
              <Text style={styles.nombre}>{cuenta.nombre}</Text>
              <Text style={styles.texto}>{cuenta.celular}</Text>
              <Text style={styles.texto}>{cuenta.email}</Text>
            </View>
            <Button label="Cambiar" variante="contorno" onPress={editar} style={styles.cambiar} />
          </View>
        )}
      </View>

      <AjustesAvisos />

      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="header" style={styles.subtitulo}>
          Mis direcciones
        </Text>
        {direcciones.length === 0 ? <Text style={styles.texto}>Se guardan solas cuando pedís con delivery.</Text> : null}
        {direcciones.map((d) => {
          const linea = `${d.calle} ${d.sinNumero ? 'S/N' : d.altura}, ${d.localidad}`;
          return (
            <View key={linea} style={[styles.tarjeta, styles.fila]}>
              <Ionicons name="location-outline" size={22} color={colors.acento} />
              <View style={{ flex: 1 }}>
                <Text style={styles.direccion}>{linea}</Text>
                {d.detalle ? <Text style={styles.texto}>{d.detalle}</Text> : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Borrar ${linea}`}
                onPress={() => quitarDireccion(d)}
                style={styles.borrar}
              >
                <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
          );
        })}
      </View>

      <Button
        label="Cerrar sesión"
        variante="contorno"
        icono={<Ionicons name="log-out-outline" size={20} color={colors.acento} />}
        onPress={() => void salir()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: spacing.md, paddingVertical: spacing.lg, gap: spacing.lg },
  tarjeta: {
    gap: 12,
    padding: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mitad: { flex: 1, paddingHorizontal: spacing.sm },
  nombre: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  texto: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
  cambiar: { paddingHorizontal: spacing.md, paddingVertical: 10 },
  subtitulo: { color: colors.textPrimary, fontSize: 16, fontWeight: '600' },
  direccion: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  borrar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontSize: 16,
  },
  error: { color: '#f2a29a', fontSize: 14 },
});
