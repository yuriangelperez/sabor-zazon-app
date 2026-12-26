import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ConfiguracionLocal } from '@sabor/types';
import { guardarDatosTransferencia, guardarPropinaActiva, mensajeError } from '@sabor/api-client';
import { Button, colors, radii, spacing, Switch, Text, TextInput } from '@sabor/ui';

type Datos = { alias: string; cvu: string; titular: string };

// Adónde transfieren los clientes y si se les ofrece dejar propina. Solo la dueña.
export function CobrosPanel({ config, onGuardado }: { config: ConfiguracionLocal; onGuardado: () => Promise<void> }) {
  const guardados: Datos = {
    alias: config.aliasTransferencia ?? '',
    cvu: config.cvu ?? '',
    titular: config.titularCuenta ?? '',
  };
  const [borrador, setBorrador] = useState<Datos | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const datos = borrador ?? guardados;
  const cambiado = datos.alias !== guardados.alias || datos.cvu !== guardados.cvu || datos.titular !== guardados.titular;

  const cvuMal = datos.cvu !== '' && !/^\d{22}$/.test(datos.cvu);
  const falta = !datos.alias.trim() && !datos.cvu;
  const problema = cvuMal ? 'El CBU o CVU tiene 22 números.' : falta ? 'Poné el alias o el CBU: sin eso no te pueden transferir.' : null;

  const guardar = async (accion: () => Promise<void>, ok: string) => {
    setGuardando(true);
    setAviso(null);
    try {
      await accion();
      await onGuardado();
      setAviso({ texto: ok });
      return true;
    } catch (err) {
      setAviso({ texto: mensajeError(err, 'No se pudo guardar.'), error: true });
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const campo = (clave: keyof Datos, etiqueta: string, max: number) => (
    <View style={{ gap: 6 }}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        value={datos[clave]}
        onChangeText={(v) => setBorrador({ ...datos, [clave]: clave === 'cvu' ? v.replace(/\D/g, '') : v })}
        maxLength={max}
        autoCapitalize="none"
        keyboardType={clave === 'cvu' ? 'number-pad' : 'default'}
        style={styles.input}
      />
    </View>
  );

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={styles.ayuda}>Son los datos que ve el cliente cuando elige pagar por transferencia. Revisalos bien.</Text>
      {campo('alias', 'Alias', 40)}
      {campo('cvu', 'CBU o CVU', 30)}
      {campo('titular', 'Titular de la cuenta', 80)}
      {cambiado ? (
        <>
          {problema ? <Text style={[styles.ayuda, { color: colors.danger }]}>{problema}</Text> : null}
          <View style={styles.acciones}>
            <Button label="Descartar" variante="contorno" disabled={guardando} onPress={() => setBorrador(null)} />
            <Button
              label={guardando ? '…' : 'Guardar datos'}
              disabled={guardando || problema != null}
              onPress={() =>
                void guardar(() => guardarDatosTransferencia(datos), 'Datos para transferir actualizados.').then(
                  (ok) => ok && setBorrador(null)
                )
              }
            />
          </View>
        </>
      ) : null}

      <View style={styles.fila}>
        <View style={{ flex: 1 }}>
          <Text style={styles.texto}>Ofrecer propina</Text>
          <Text style={styles.ayuda}>El cliente elige si deja algo al finalizar el pedido.</Text>
        </View>
        <Switch
          accessibilityLabel="Ofrecer propina"
          value={config.propinaActiva}
          disabled={guardando}
          onValueChange={(v) =>
            void guardar(() => guardarPropinaActiva(v), v ? 'La propina aparece al finalizar.' : 'Ya no se ofrece propina.')
          }
          trackColor={{ true: colors.success, false: colors.surfaceAlt }}
        />
      </View>
      {aviso ? <Text style={[styles.aviso, aviso.error && { color: colors.danger }]}>{aviso.texto}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  etiqueta: { color: colors.textSecondary, fontSize: 13, fontWeight: '500' },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontSize: 15,
  },
  acciones: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.sm },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  texto: { color: colors.textPrimary, fontSize: 15 },
  ayuda: { color: colors.textMuted, fontSize: 12 },
  aviso: { color: colors.success, fontSize: 13, fontWeight: '600' },
});
