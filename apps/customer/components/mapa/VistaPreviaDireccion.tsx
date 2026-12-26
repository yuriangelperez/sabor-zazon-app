import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Punto } from '@sabor/types';
import { abrirDireccionEnMapa, abrirPuntoEnMapa, Button, colors, MapaItem, spacing, Text } from '@sabor/ui';

interface VistaPreviaDireccionProps {
  /** Último punto encontrado para la dirección (se mantiene mientras busca la nueva, así el mapa no parpadea). */
  punto: Punto | null;
  /** Dirección exacta que encontró el buscador, para "Ver en Maps". null: se abre el punto (pin marcado a mano). */
  direccionExacta: string | null;
  /** Está esperando a que deje de escribir o buscando la dirección. */
  buscando: boolean;
}

/**
 * Vista previa del checkout, como "Ver en el mapa" de newyou-app: mientras el
 * cliente escribe la dirección se muestra en un mapa de OpenStreetMap (gratis,
 * sin clave) y con "Ver en Maps" la abre en Google Maps para comprobar que la
 * encontramos bien.
 */
export function VistaPreviaDireccion({ punto, direccionExacta, buscando }: VistaPreviaDireccionProps) {
  if (!punto && !buscando) return null;

  const verEnMaps = () => {
    if (direccionExacta) void abrirDireccionEnMapa(direccionExacta);
    else if (punto) void abrirPuntoEnMapa(punto.lat, punto.lng);
  };

  return (
    <View style={styles.wrapper}>
      {punto ? (
        <View style={buscando && styles.desactualizado}>
          <MapaItem latitud={punto.lat} longitud={punto.lng} titulo="Vista previa de tu dirección" />
        </View>
      ) : null}
      {buscando ? (
        <View style={styles.fila}>
          <ActivityIndicator size="small" color={colors.acento} />
          <Text style={styles.ayuda}>Buscando tu dirección en el mapa…</Text>
        </View>
      ) : punto ? (
        <Button
          label="Ver en Maps"
          variante="contorno"
          onPress={verEnMaps}
          icono={<Ionicons name="map-outline" size={18} color={colors.acento} />}
          style={styles.boton}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm },
  desactualizado: { opacity: 0.5 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ayuda: { color: colors.textMuted, fontSize: 12 },
  boton: { paddingVertical: 10 },
});
