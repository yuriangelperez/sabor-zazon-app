import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { MovimientoRelleno, Producto, RellenoLocal, Rendimiento } from '@sabor/types';
import { contarRelleno, guardarAvisarCon, guardarRendimientos, mensajeError } from '@sabor/api-client';
import { acentoAlpha, Button, colors, Text, TextInput } from '@sabor/ui';
import {
  alcanzaPara,
  cantidadConUnidad,
  cantidadCorta,
  GRAMOS_BOLSA,
  gramosSiSalen,
  leerNumero,
  nombreUnidad,
  numeroCorto,
  quedaPoco,
} from '@sabor/utils';

import { LINEA, MAL, usePagina } from '../constants/panel';
import { Nivel, piezas } from './piezas';

const PASO = { bolsa: 1, kg: 0.5, unidad: 1 } as const;
const AYUDA_RINDE = {
  bolsa: `Cuántos salen de una bolsa de ${GRAMOS_BOLSA} g:`,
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
  const { angosta } = usePagina();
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

  // Con lo que hay, el máximo de cada tipo: "Hasta 28 arepas o 84 empanadas".
  const maximo = (prefijo: string) =>
    Math.max(0, ...rendimientos.filter((x) => x.productoId.startsWith(prefijo)).map((x) => alcanzaPara(r, x.valor)));
  const alcanza =
    r.cantidad == null
      ? 'Sin contar'
      : r.unidad === 'unidad'
        ? `Hasta ${Math.floor(r.cantidad / 6)} porciones de 6`
        : `Hasta ${maximo('arepa')} arepas o ${maximo('empanada')} empanadas`;
  // La barra se llena con cinco veces lo que dispara el aviso de "queda poco".
  const nivel = r.cantidad == null ? 0 : r.cantidad / Math.max(0.001, r.avisarCon * 5);

  const nombre = (
    <View style={{ flex: 1.1, minWidth: 0 }}>
      <View style={styles.nombreFila}>
        <Text style={styles.nombre}>{r.nombre}</Text>
        {agotado || poco ? (
          <View style={styles.alerta}>
            <Ionicons name="warning-outline" size={16} color="#F3A483" />
            <Text style={styles.alertaTexto}>{agotado ? 'Agotado' : 'Queda poco'}</Text>
          </View>
        ) : null}
      </View>
      {angosta ? null : <Text style={styles.nota}>{alcanza}</Text>}
    </View>
  );
  const cantidad = (
    <Text style={[styles.cantidad, !angosta && { width: 112, textAlign: 'right' }]}>
      {r.cantidad == null ? '—' : cantidadCorta(r.unidad, r.cantidad)}
      <Text style={styles.unidad}> {nombreUnidad(r.unidad, r.cantidad ?? 0)}</Text>
    </Text>
  );
  const textoNota = (
    <Text
      accessibilityLiveRegion="polite"
      style={[styles.nota, escrito.trim() !== '' && { color: colors.acento, fontWeight: '600' }, error != null && { color: MAL }]}
    >
      {nota()}
    </Text>
  );
  const conteo = (
    <View style={styles.linea}>
      <Paso icono="remove" etiqueta={`Restar ${r.nombre}`} onPress={() => mover(-PASO[r.unidad])} />
      <TextInput
        accessibilityLabel={`Cuánto hay ahora de ${r.nombre}`}
        value={escrito}
        onChangeText={setEscrito}
        onSubmitEditing={contar}
        keyboardType="decimal-pad"
        maxLength={7}
        placeholder={r.cantidad == null ? '0' : cantidadCorta(r.unidad, r.cantidad)}
        placeholderTextColor={colors.textSecondary}
        style={[piezas.campo, styles.input]}
      />
      <Paso icono="add" etiqueta={`Sumar ${r.nombre}`} onPress={() => mover(PASO[r.unidad])} />
      {escrito.trim() ? (
        <Button label={guardando ? '…' : 'Guardar'} disabled={!valido || guardando} onPress={contar} style={styles.guardar} />
      ) : null}
    </View>
  );
  const flecha = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver para qué alcanza: ${r.nombre}`}
      accessibilityState={{ expanded: abierta }}
      aria-expanded={abierta}
      onPress={() => setAbierta(!abierta)}
      style={styles.flecha}
    >
      <Ionicons name={abierta ? 'chevron-down' : 'chevron-forward'} size={20} color={colors.acento} />
    </Pressable>
  );

  const grupos = [
    { titulo: 'Arepas', filas: rendimientos.filter((x) => x.productoId.startsWith('arepa')) },
    { titulo: 'Empanadas', filas: rendimientos.filter((x) => x.productoId.startsWith('empanada')) },
    { titulo: 'Porciones', filas: rendimientos.filter((x) => !/^(arepa|empanada)/.test(x.productoId)) },
  ].filter((g) => g.filas.length > 0);

  return (
    <View style={[styles.fila, !primera && styles.separada]}>
      {angosta ? (
        <>
          <View style={styles.linea}>
            {nombre}
            {cantidad}
            {flecha}
          </View>
          {conteo}
          {textoNota}
        </>
      ) : (
        <View style={[styles.linea, { gap: 16 }]}>
          {nombre}
          {cantidad}
          <View style={{ flex: 1.3, minWidth: 0, gap: 6 }}>
            <Nivel parte={nivel} poco={poco} agotado={agotado} />
            {textoNota}
          </View>
          {conteo}
          {flecha}
        </View>
      )}

      {abierta ? (
        <View style={styles.detalle}>
          {!r.revisado ? (
            <Text style={[styles.nota, { color: '#F3A483' }]}>
              Estos números son una estimación nuestra. Corregilos con los tuyos para que la cuenta salga bien.
            </Text>
          ) : null}
          {editando ? (
            <>
              <Text style={piezas.fuerte}>{AYUDA_RINDE[r.unidad]}</Text>
              {rendimientos.map((x) => (
                <Campo
                  key={x.productoId}
                  etiqueta={nombreDe(x.productoId, productos)}
                  valor={editando.valores[x.productoId]}
                  nota={r.unidad === 'bolsa' && valoresNuevos[x.productoId] ? `${gramosSiSalen(valoresNuevos[x.productoId]!)} cada una` : undefined}
                  onChange={(v) => setEditando({ ...editando, valores: { ...editando.valores, [x.productoId]: v } })}
                />
              ))}
              <Campo
                etiqueta={`Avisar cuando queden (${nombreUnidad(r.unidad, 2)})`}
                valor={editando.avisar}
                onChange={(avisar) => setEditando({ ...editando, avisar })}
              />
              <View style={styles.linea}>
                <Button label="Descartar" variante="contorno" onPress={() => setEditando(null)} style={piezas.medio} />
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
                  style={piezas.medio}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={piezas.fuerte}>
                {r.cantidad == null ? AYUDA_RINDE[r.unidad] : 'Con eso podés hacer una de estas opciones:'}
              </Text>
              <View style={styles.grupos}>
                {grupos.map((g) => (
                  <View key={g.titulo} style={{ flex: 1, minWidth: 120, gap: 3 }}>
                    <Text style={piezas.ayuda}>{g.titulo}</Text>
                    {g.filas.map((x) => (
                      <View key={x.productoId} style={styles.opcion}>
                        <Text style={styles.opcionNumero}>
                          {r.cantidad == null ? `${numeroCorto(x.valor)}${r.unidad === 'kg' ? ' g' : ''}` : alcanzaPara(r, x.valor)}
                        </Text>
                        <Text style={[piezas.texto, { flex: 1 }]}>{nombreDe(x.productoId, productos).replace(/^(Arepa|Empanada) (de )?/, '')}
                          {r.unidad === 'unidad' || (r.unidad === 'kg' && r.cantidad == null) ? null : (
                            <Text style={styles.nota}> {r.unidad === 'bolsa' ? gramosSiSalen(x.valor) : `${numeroCorto(x.valor)} g`}</Text>
                          )}
                        </Text>
                      </View>
                    ))}
                  </View>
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
                icono={<Ionicons name="create-outline" size={18} color={colors.acento} />}
                style={{ minHeight: 48, paddingVertical: 8 }}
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

function Campo({ etiqueta, valor, nota, onChange }: { etiqueta: string; valor: string; nota?: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.linea}>
      <Text style={[piezas.texto, { flex: 1 }]}>{etiqueta}</Text>
      {nota ? <Text style={styles.nota}>{nota}</Text> : null}
      <TextInput
        accessibilityLabel={etiqueta}
        value={valor}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        maxLength={6}
        style={[piezas.campo, styles.input]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { paddingVertical: 12, gap: 6 },
  separada: { borderTopWidth: 1, borderTopColor: LINEA },
  linea: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nombreFila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  nombre: { color: colors.textPrimary, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  alerta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  alertaTexto: { color: '#F3A483', fontSize: 13, fontWeight: '600' },
  cantidad: { color: colors.textPrimary, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  unidad: { color: colors.textSecondary, fontSize: 15, fontWeight: '400' },
  flecha: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  paso: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: acentoAlpha(0.55),
    backgroundColor: acentoAlpha(0.06),
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: { width: 76, minHeight: 44, paddingHorizontal: 6, fontWeight: '600', textAlign: 'center' },
  guardar: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 14 },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  detalle: { gap: 12, paddingTop: 8, paddingBottom: 6, width: '100%', maxWidth: 560 },
  grupos: { flexDirection: 'row', flexWrap: 'wrap', gap: 22 },
  opcion: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  opcionNumero: { minWidth: 26, color: colors.acento, fontSize: 16, fontWeight: '700' },
});
