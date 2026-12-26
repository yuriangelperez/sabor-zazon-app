import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { colors, radii, Text } from '@sabor/ui';

// "Copiar" → "Copiado" por dos segundos.
export function BotonCopiar({ valor, etiqueta }: { valor: string; etiqueta: string }) {
  const [copiado, setCopiado] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(espera.current), []);

  const copiar = async () => {
    try {
      await Clipboard.setStringAsync(valor);
    } catch {
      return; // el navegador no dejó copiar: el dato igual se puede seleccionar
    }
    setCopiado(true);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => setCopiado(false), 2000);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copiado ? `${etiqueta}: copiado` : `Copiar ${etiqueta}`}
      onPress={() => void copiar()}
      style={styles.boton}
    >
      <Text style={styles.texto}>{copiado ? 'Copiado' : 'Copiar'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    minHeight: 44,
    minWidth: 94,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.acento,
  },
  texto: { color: colors.acento, fontSize: 14, fontWeight: '700' },
});
