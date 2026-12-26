import { StyleSheet, View } from 'react-native';
import { colors, Text } from '@sabor/ui';
import { medidasDe, pidePeso, pieza, type Escrito } from '@sabor/utils';

import { Desplegable } from '../Desplegable';
import { CampoFila } from './comun';

// En qué se escribe una cantidad. Si solo hay una forma, la muestra y listo.
export function ElegirMedida({ id, nombre, unidad, medida, onCambio, ancho }: {
  id: string;
  nombre: string;
  unidad: string;
  medida: string;
  onCambio: (medida: string) => void;
  ancho?: number;
}) {
  const medidas = medidasDe(id, unidad);
  return (
    <View style={[styles.medida, ancho != null && { width: ancho }]}>
      {medidas.length > 1 ? (
        <Desplegable compacto titulo={`Unidad de ${nombre}`} valor={medida} opciones={medidas.map((m) => ({ id: m.id, label: m.id }))} onChange={onCambio} />
      ) : (
        <Text style={styles.nota}>{medidas[0].id}</Text>
      )}
    </View>
  );
}

// "Cada cabeza pesa 50 gramos": hace falta para pasar lo contado a kilos.
export function PesoPieza({ id, nombre, unidad, escrito, onCambio }: {
  id: string;
  nombre: string;
  unidad: string;
  escrito: Escrito;
  onCambio: (pesa: string) => void;
}) {
  if (!pidePeso(id, unidad, escrito.medida)) return null;
  return (
    <View style={styles.peso}>
      <Text style={styles.nota}>Cada {pieza(id, unidad, escrito.medida)} pesa</Text>
      <CampoFila etiqueta={`Cuántos gramos pesa cada ${pieza(id, unidad, escrito.medida)} de ${nombre}`} valor={escrito.pesa} onCambio={onCambio} ancho={64} />
      <Text style={styles.nota}>g aprox.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  medida: { minHeight: 46, justifyContent: 'center' },
  peso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
});
