import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, colors, radii, spacing, Text } from '@sabor/ui';
import { describirMomento } from '@sabor/utils';

import { PUEDE_SER_PRINCIPAL, type EstadoCompuPrincipal } from '../services/compuPrincipal';

// Elegir qué compu tiene que estar prendida para que el local reciba pedidos.
export function CompuPrincipalPanel({ compu, cargando, error, elegirEsta, quitar }: EstadoCompuPrincipal) {
  const [guardando, setGuardando] = useState(false);

  const ejecutar = async (accion: () => Promise<void>) => {
    setGuardando(true);
    await accion();
    setGuardando(false);
  };

  if (cargando) return <Text style={styles.ayuda}>Cargando…</Text>;

  return (
    <View style={styles.contenedor}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {compu ? (
        <View style={[styles.estado, compu.conectada ? styles.conectada : styles.apagada]}>
          <Text style={styles.estadoTexto}>
            {compu.esEsta ? 'Es esta compu' : compu.nombre}
            {compu.conectada
              ? ': prendida y conectada.'
              : `: sin conexión desde ${describirMomento(compu.ultimoLatido)}. El local está cerrado.`}
          </Text>
        </View>
      ) : null}
      <Text style={styles.ayuda}>
        {compu
          ? 'Si se apaga, se queda sin internet o se cierra recepción en esa compu, el local cierra en unos 2 minutos. Cuando vuelve, se abre solo.'
          : 'No hay ninguna elegida: el local abre y cierra solo por horario. Si elegís una, solo recibe pedidos mientras esté prendida y con recepción abierta.'}
      </Text>
      {!PUEDE_SER_PRINCIPAL && !compu ? (
        <Text style={styles.ayuda}>Para elegirla, abrí recepción en el navegador de esa compu y entrá a Ajustes.</Text>
      ) : null}
      <View style={styles.acciones}>
        {compu ? (
          <Button label="Dejar de usarla" variante="contorno" disabled={guardando} onPress={() => void ejecutar(quitar)} />
        ) : null}
        {PUEDE_SER_PRINCIPAL && !compu?.esEsta ? (
          <Button label="Usar esta compu" disabled={guardando} onPress={() => void ejecutar(elegirEsta)} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { gap: spacing.sm },
  estado: { padding: spacing.sm, borderRadius: radii.sm, borderWidth: 1 },
  conectada: { borderColor: 'rgba(34,197,94,0.4)', backgroundColor: 'rgba(34,197,94,0.08)' },
  apagada: { borderColor: colors.danger, backgroundColor: 'rgba(231,76,60,0.12)' },
  estadoTexto: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  ayuda: { color: colors.textMuted, fontSize: 12 },
  error: { color: colors.danger },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
});
