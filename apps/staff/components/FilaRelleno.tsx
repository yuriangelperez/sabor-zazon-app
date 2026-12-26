import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { MovimientoRelleno, Producto, RellenoLocal, Rendimiento } from '@sabor/types';
import { contarRelleno, guardarAvisarCon, guardarRendimientos, mensajeError } from '@sabor/api-client';
import { Button, colors, radii, spacing, Text, TextInput } from '@sabor/ui';
import {
  alcanzaPara,
  cantidadConUnidad,
  cantidadCorta,
  leerNumero,
  nombreUnidad,
  numeroCorto,
  quedaPoco,
} from '@sabor/utils';

import { COLOR_POCO } from '../constants/panel';

const PASO = { bolsa: 1, kg: 0.5, unidad: 1 } as const;
const AYUDA_RINDE = {
  bolsa: 'Cuántos salen de una bolsa:',
  kg: 'Gramos que lleva cada uno:',
  unidad: 'Cuántos trae cada uno:',
} as const;

// "arepa-pelua" → "Arepa Pelúa". La arepa de porotos solo existe en los combos.
function nombreDe(id: string, productos: Producto[]): string {
  const nombre = productos.find((p) => p.id === id)?.nombre;
  if (nombre) return nombre;
  const texto = id.replace(/-/g, ' ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Una línea por relleno: cuánto hay, el conteo y, al abrirla, para qué alcanza.
export function FilaRelleno({
  relleno: r,
  rendimientos,
  movimientos,
  productos,
  primera,
  onCambio,
}: {
  relleno: RellenoLocal;
  rendimientos: Rendimiento[];
  movimientos: MovimientoRelleno[]; // los de hoy
  productos: Producto[];
  primera: boolean;
  onCambio: () => Promise<void>;
}) {
  const [escrito, setEscrito] = useState('');
  const [abierta, setAbierta] = useState(false);
  const [editando, setEditando] = useState<{ avisar: string; valores: Record<string, string> } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ejecutar = async (accion: () => Promise<unknown>, alTerminar: () => void) => {
    setGuardando(true);
    setError(null);
    try {
      await accion();
      await onCambio();
      alTerminar();
    } catch (err) {
      setError(mensajeError(err, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const nuevo = leerNumero(escrito);
  const valido = nuevo != null && (r.unidad !== 'unidad' || Number.isInteger(nuevo));
  const contar = () => {
    if (valido && !guardando) void ejecutar(() => contarRelleno(r.id, nuevo), () => setEscrito(''));
  };
  const mover = (paso: number) =>
    setEscrito(numeroCorto(Math.max(0, (leerNumero(escrito) ?? r.cantidad ?? 0) + paso), 2));

  const agotado = r.agotadoSolo;
  const poco = !agotado && quedaPoco(r);
  const suma = (signo: 1 | -1) =>
    movimientos.reduce((acc, m) => (Math.sign(m.cambio) === signo ? acc + Math.abs(m.cambio) : acc), 0);

  const nota = () => {
    if (error) return error;
    if (escrito.trim()) {
      if (!valido) return r.unidad === 'unidad' ? 'Escribí un número entero, por ejemplo 96.' : 'Escribí un número, por ejemplo 12 o 2,5.';
      if (r.cantidad == null) return 'Desde ahora se descuenta solo con cada pedido.';
      const cambio = nuevo - r.cantidad;
      if (Math.abs(cambio) < 0.005) return 'Es lo mismo que ya figura.';
      return `${cambio < 0 ? 'Se gastaron' : 'Se agregaron'} ${cantidadConUnidad(r.unidad, Math.abs(cambio))}.`;
    }
    if (r.cantidad == null) return 'Sin contar todavía: escribí cuánto hay.';
    if (movimientos.length === 0) return 'Hoy no hubo cambios.';
    return `Hoy se gastaron ${cantidadConUnidad(r.unidad, suma(-1))} y se agregaron ${cantidadConUnidad(r.unidad, suma(1))}.`;
  };

  const valoresNuevos = editando
    ? Object.fromEntries(rendimientos.map((x) => [x.productoId, leerNumero(editando.valores[x.productoId])]))
    : {};
  const avisarNuevo = editando ? leerNumero(editando.avisar) : null;
  const edicionValida = avisarNuevo != null && Object.values(valoresNuevos).every((v) => v != null && v > 0);

  return (
    <View style={[styles.fila, !primera && styles.separada]}>
      <View style={styles.linea}>
        <View style={{ flex: 1 }}>
          <Text style={styles.nombre}>{r.nombre}</Text>
          {agotado || poco ? (
            <View style={styles.alerta}>
              <Ionicons name="warning-outline" size={14} color={agotado ? colors.danger : COLOR_POCO} />
              <Text style={[styles.alertaTexto, { color: agotado ? colors.danger : COLOR_POCO }]}>
                {agotado ? 'Agotado: no se vende' : 'Queda poco'}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.cantidad}>
          {r.cantidad == null ? '—' : cantidadCorta(r.unidad, r.cantidad)}
          <Text style={styles.unidad}> {nombreUnidad(r.unidad, r.cantidad ?? 0)}</Text>
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver para qué alcanza: ${r.nombre}`}
          accessibilityState={{ expanded: abierta }}
          onPress={() => setAbierta(!abierta)}
          style={styles.flecha}
        >
          <Ionicons name={abierta ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.linea}>
        <Paso icono="remove" etiqueta={`Restar ${r.nombre}`} onPress={() => mover(-PASO[r.unidad])} />
        <TextInput
          accessibilityLabel={`Cuánto hay ahora de ${r.nombre}`}
          value={escrito}
          onChangeText={setEscrito}
          onSubmitEditing={contar}
          keyboardType="decimal-pad"
          maxLength={7}
          placeholder={r.cantidad == null ? '¿Cuánto hay?' : cantidadCorta(r.unidad, r.cantidad)}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { flex: 1 }]}
        />
        <Paso icono="add" etiqueta={`Sumar ${r.nombre}`} onPress={() => mover(PASO[r.unidad])} />
        {escrito.trim() ? (
          <Button label={guardando ? '…' : 'Guardar'} disabled={!valido || guardando} onPress={contar} style={styles.guardar} />
        ) : null}
      </View>
      <Text accessibilityLiveRegion="polite" style={[styles.nota, escrito.trim() !== '' && { color: colors.acento }, error != null && { color: colors.danger }]}>
        {nota()}
      </Text>

      {abierta ? (
        <View style={styles.detalle}>
          {!r.revisado ? (
            <Text style={[styles.nota, { color: COLOR_POCO }]}>
              Estos números son una estimación nuestra. Corregilos con los tuyos para que la cuenta salga bien.
            </Text>
          ) : null}
          {editando ? (
            <>
              <Text style={styles.nota}>{AYUDA_RINDE[r.unidad]}</Text>
              {rendimientos.map((x) => (
                <Campo
                  key={x.productoId}
                  etiqueta={nombreDe(x.productoId, productos)}
                  valor={editando.valores[x.productoId]}
                  onChange={(v) => setEditando({ ...editando, valores: { ...editando.valores, [x.productoId]: v } })}
                />
              ))}
              <Campo
                etiqueta={`Avisar cuando queden (${nombreUnidad(r.unidad, 2)})`}
                valor={editando.avisar}
                onChange={(avisar) => setEditando({ ...editando, avisar })}
              />
              <View style={styles.linea}>
                <Button label="Descartar" variante="contorno" onPress={() => setEditando(null)} style={styles.accion} />
                <Button
                  label={guardando ? '…' : 'Guardar'}
                  disabled={!edicionValida || guardando}
                  onPress={() =>
                    void ejecutar(
                      async () => {
                        await guardarRendimientos(r.id, valoresNuevos as Record<string, number>);
                        await guardarAvisarCon(r.id, avisarNuevo!);
                      },
                      () => setEditando(null)
                    )
                  }
                  style={styles.accion}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.nota}>
                {r.cantidad == null ? AYUDA_RINDE[r.unidad] : 'Con lo que hay podés hacer una de estas opciones:'}
              </Text>
              <View style={styles.opciones}>
                {rendimientos.map((x) => (
                  <Text key={x.productoId} style={styles.opcion}>
                    <Text style={styles.opcionNumero}>
                      {r.cantidad == null ? `${numeroCorto(x.valor)}${r.unidad === 'kg' ? ' g' : ''}` : alcanzaPara(r, x.valor)}
                    </Text>{' '}
                    {nombreDe(x.productoId, productos)}
                  </Text>
                ))}
              </View>
              <Button
                label={r.unidad === 'kg' ? 'Cambiar cuántos gramos lleva' : 'Cambiar cuánto rinde'}
                variante="contorno"
                onPress={() =>
                  setEditando({
                    avisar: numeroCorto(r.avisarCon, 2),
                    valores: Object.fromEntries(rendimientos.map((x) => [x.productoId, numeroCorto(x.valor, 2)])),
                  })
                }
                style={{ paddingVertical: 10, alignSelf: 'flex-start' }}
              />
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

function Paso({ icono, etiqueta, onPress }: { icono: 'add' | 'remove'; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} onPress={onPress} style={styles.paso}>
      <Ionicons name={icono} size={20} color={colors.acento} />
    </Pressable>
  );
}

function Campo({ etiqueta, valor, onChange }: { etiqueta: string; valor: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.linea}>
      <Text style={styles.campoTexto}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        value={valor}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        maxLength={6}
        style={[styles.input, { width: 88 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { paddingHorizontal: 14, paddingVertical: 10, gap: 6 },
  separada: { borderTopWidth: 1, borderTopColor: colors.border },
  linea: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  nombre: { color: colors.textPrimary, fontSize: 15, fontWeight: '700' },
  alerta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  alertaTexto: { fontSize: 12, fontWeight: '600' },
  cantidad: { color: colors.textPrimary, fontSize: 20, fontWeight: '700' },
  unidad: { color: colors.textSecondary, fontSize: 13 },
  flecha: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  paso: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    maxWidth: 220,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  guardar: { minHeight: 44, paddingVertical: 8, paddingHorizontal: spacing.md },
  nota: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  detalle: { gap: 10, paddingTop: 10, marginTop: 4, borderTopWidth: 1, borderTopColor: colors.border },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opcion: { flexGrow: 1, flexBasis: 150, color: colors.textSecondary, fontSize: 13 },
  opcionNumero: { color: colors.acento, fontSize: 15, fontWeight: '700' },
  campoTexto: { flex: 1, color: colors.textPrimary, fontSize: 14 },
  accion: { flex: 1, minHeight: 44, paddingVertical: 8 },
});
