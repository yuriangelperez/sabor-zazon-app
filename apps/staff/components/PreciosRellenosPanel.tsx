import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Producto } from '@sabor/types';
import { guardarOpcionesProducto, mensajeError } from '@sabor/api-client';
import { Button, colors, Text, TextInput } from '@sabor/ui';
import {
  aplicarPreciosRelleno,
  preciosDeRellenos,
  RELLENOS_COMBO,
  type PiezaCombo,
  type PreciosRelleno,
} from '@sabor/utils';

import { piezas } from './piezas';

type Formulario = Record<PiezaCombo, Record<string, string>>;

const PIEZAS: { id: PiezaCombo; titulo: string }[] = [
  { id: 'arepa', titulo: 'En arepas' },
  { id: 'empanada', titulo: 'En empanadas' },
];

const aFormulario = (p: PreciosRelleno): Formulario => ({
  arepa: Object.fromEntries(Object.entries(p.arepa).map(([k, v]) => [k, String(v)])),
  empanada: Object.fromEntries(Object.entries(p.empanada).map(([k, v]) => [k, String(v)])),
});

const aPrecios = (f: Formulario): PreciosRelleno => ({
  arepa: Object.fromEntries(Object.entries(f.arepa).map(([k, v]) => [k, Number(v.replace(/\D/g, '')) || 0])),
  empanada: Object.fromEntries(Object.entries(f.empanada).map(([k, v]) => [k, Number(v.replace(/\D/g, '')) || 0])),
});

// Precio adicional de cada relleno al armar un combo (ej. Pelúa +$400 en
// arepa). Se aplica a todos los combos y a los que se creen después.
export function PreciosRellenosPanel({ productos, onCambio }: { productos: Producto[]; onCambio: () => Promise<void> }) {
  const actuales = useMemo(() => preciosDeRellenos(productos), [productos]);
  const [form, setForm] = useState<Formulario>(() => aFormulario(actuales));
  const [tocado, setTocado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);

  // Si otro dispositivo cambia los precios, se reflejan mientras no haya
  // cambios sin guardar acá.
  useEffect(() => {
    if (!tocado) setForm(aFormulario(actuales));
  }, [actuales, tocado]);

  const cambiar = (pieza: PiezaCombo, clave: string, valor: string) => {
    setTocado(true);
    setAviso(null);
    setForm((f) => ({ ...f, [pieza]: { ...f[pieza], [clave]: valor.replace(/\D/g, '') } }));
  };

  const guardar = async () => {
    setGuardando(true);
    setAviso(null);
    try {
      const precios = aPrecios(form);
      const cambios = productos
        .map((p) => ({ p, grupos: aplicarPreciosRelleno(p.gruposOpciones, precios) }))
        .filter((c) => c.grupos !== null);
      await Promise.all(cambios.map((c) => guardarOpcionesProducto(c.p.id, c.grupos!)));
      setTocado(false);
      await onCambio();
      setAviso({
        texto:
          cambios.length === 0
            ? 'No había cambios para guardar.'
            : `Listo: se actualizaron ${cambios.length} ${cambios.length === 1 ? 'combo' : 'combos'}.`,
      });
    } catch (err) {
      setAviso({ texto: mensajeError(err, 'No se pudieron guardar los precios.'), error: true });
    } finally {
      setGuardando(false);
    }
  };

  const descartar = () => {
    setTocado(false);
    setAviso(null);
    setForm(aFormulario(actuales));
  };

  return (
    <>
      <Text style={piezas.intro}>
        Lo que se suma al precio del combo cuando eligen ese relleno. Dejá 0 para que no tenga costo extra.
      </Text>

      <View style={styles.columnas}>
        {PIEZAS.map((pieza) => (
          <View key={pieza.id} style={[piezas.tarjeta, styles.tarjeta]}>
            <Text accessibilityRole="header" style={styles.titulo}>
              {pieza.titulo}
            </Text>
            {RELLENOS_COMBO.map((r) => (
              <View key={r.clave} style={piezas.linea}>
                <Text style={[piezas.texto, { flex: 1 }]}>{r.nombre}</Text>
                <Text style={piezas.ayuda}>+ $</Text>
                <TextInput
                  value={form[pieza.id][r.clave] ?? '0'}
                  onChangeText={(v) => cambiar(pieza.id, r.clave, v)}
                  keyboardType="number-pad"
                  maxLength={6}
                  selectTextOnFocus
                  style={[piezas.campo, { width: 104, textAlign: 'right' }]}
                  accessibilityLabel={`Precio adicional ${r.nombre} ${pieza.titulo.toLowerCase()}`}
                />
              </View>
            ))}
          </View>
        ))}
      </View>

      {aviso ? <Text style={aviso.error ? piezas.error : piezas.exito}>{aviso.texto}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label={guardando ? 'Guardando…' : 'Guardar precios'}
          onPress={() => void guardar()}
          disabled={guardando}
          style={{ paddingHorizontal: 28, minHeight: 48, paddingVertical: 8 }}
        />
        {tocado ? <Button label="Descartar" variante="contorno" onPress={descartar} disabled={guardando} style={{ paddingVertical: 8 }} /> : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  columnas: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  tarjeta: { flexGrow: 1, flexBasis: 300, minWidth: 0, padding: 18, gap: 14 },
  titulo: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
});
