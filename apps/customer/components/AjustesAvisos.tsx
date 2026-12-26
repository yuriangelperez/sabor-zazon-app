import { StyleSheet, Switch, View } from 'react-native';
import { acentoAlpha, colors, radii, Text } from '@sabor/ui';

import { useAvisos } from '../hooks/useAvisos';

// Interruptores de avisos en "Tu cuenta".
export function AjustesAvisos() {
  const { estado, promociones, ocupado, error, prender, apagar } = useAvisos();
  if (estado === null || estado === 'sin_soporte') return null;
  const prendidos = estado === 'prendidos';

  return (
    <View style={styles.tarjeta}>
      <Interruptor
        titulo="Avisos de mi pedido"
        texto={
          estado === 'bloqueados'
            ? 'Están bloqueados. Activalos en los ajustes del celular, en Notificaciones.'
            : 'Cuando se prepara, está listo y suma un sello.'
        }
        valor={prendidos}
        deshabilitado={ocupado || estado === 'bloqueados'}
        onChange={(v) => void (v ? prender() : apagar())}
      />
      {prendidos ? (
        <>
          <View style={styles.separador} />
          <Interruptor
            titulo="Promociones"
            texto="Ofertas y recordatorios del local."
            valor={promociones}
            deshabilitado={ocupado}
            onChange={(v) => void prender(v)}
          />
        </>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

interface InterruptorProps {
  titulo: string;
  texto: string;
  valor: boolean;
  deshabilitado: boolean;
  onChange: (v: boolean) => void;
}

function Interruptor({ titulo, texto, valor, deshabilitado, onChange }: InterruptorProps) {
  return (
    <View style={styles.fila}>
      <View style={{ flex: 1 }}>
        <Text style={styles.titulo}>{titulo}</Text>
        <Text style={styles.texto}>{texto}</Text>
      </View>
      <Switch
        accessibilityLabel={titulo}
        value={valor}
        onValueChange={onChange}
        disabled={deshabilitado}
        trackColor={{ false: '#3f3f46', true: acentoAlpha(0.5) }}
        thumbColor={valor ? colors.acento : colors.textSecondary}
        {...{ activeThumbColor: colors.acento }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    gap: 12,
    padding: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  titulo: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  texto: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  separador: { height: 1, backgroundColor: colors.border },
  error: { color: '#f2a29a', fontSize: 14 },
});
