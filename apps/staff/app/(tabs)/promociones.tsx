import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AvisoAutomatico, Promociones as DatosPromociones, PublicoPromocion } from '@sabor/types';
import { getAvisosAutomaticos, getPromociones, guardarAvisoAutomatico, lanzarPromocion, mensajeError } from '@sabor/api-client';
import { Button, colors, Recargar, spacing, Text, TextInput, useAlRecargar } from '@sabor/ui';

import { Caja } from '../../components/Caja';
import { Campo, Interruptor, Opcion, piezas, Tabla } from '../../components/piezas';
import { BORDE_CAMPO, LINEA, usePagina } from '../../constants/panel';

const PUBLICOS: { id: PublicoPromocion; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'sin_pedir', label: 'Hace 15 días que no piden' },
  { id: 'falta_uno', label: 'Les falta 1 sello' },
];
const personas = (n: number) => (n === 1 ? '1 persona' : `${n} personas`);

// Solo la dueña: mandar una promoción a quienes tienen la app y editar los
// mensajes que salen solos.
export default function Promociones() {
  const { contenido, dosColumnas } = usePagina();
  const [datos, setDatos] = useState<DatosPromociones | null>(null);
  const [avisos, setAvisos] = useState<AvisoAutomatico[]>([]);
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [destino, setDestino] = useState<PublicoPromocion>('todos');
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([getPromociones(), getAvisosAutomaticos()]);
      setDatos(p);
      setAvisos(a);
      setError(null);
    } catch (err) {
      setError(mensajeError(err));
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  useAlRecargar(cargar);

  if (!datos) {
    return error ? (
      <Text style={[piezas.error, { padding: spacing.md }]}>{error}</Text>
    ) : (
      <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.xl }} />
    );
  }

  const cuantos = datos.publico[destino];
  const completa = titulo.trim() !== '' && texto.trim() !== '';
  const editar = (cambio: () => void) => {
    cambio();
    setConfirmando(false);
    setResultado(null);
  };

  const mandar = async () => {
    setEnviando(true);
    setError(null);
    try {
      const n = await lanzarPromocion(titulo, texto, destino);
      setResultado(`Listo, la promoción sale para ${personas(n)}.`);
      setTitulo('');
      setTexto('');
      await cargar();
    } catch (err) {
      setError(mensajeError(err, 'No se pudo mandar.'));
    } finally {
      setEnviando(false);
      setConfirmando(false);
    }
  };

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={contenido} refreshControl={<Recargar />}>
      <View style={[{ gap: 16 }, dosColumnas && { flexDirection: 'row' }]}>
      <View style={[styles.columna, dosColumnas && { flex: 1.2 }]}>
        <Caja titulo="Mandar una promoción" icono="megaphone-outline">
          <Campo etiqueta="Título" value={titulo} maxLength={40} placeholder="Ej: Tequeños en promoción" onChangeText={(v) => editar(() => setTitulo(v))} />
          <Campo etiqueta="Mensaje" value={texto} maxLength={120} multiline placeholder="Ej: 8 tequeños con salsa de ajo por $10.499." onChangeText={(v) => editar(() => setTexto(v))} />
          <Text style={[piezas.etiqueta, { marginBottom: -8 }]}>A quién</Text>
          <View style={piezas.opciones}>
            {PUBLICOS.map((p) => (
              <Opcion key={p.id} texto={p.label} elegida={destino === p.id} onPress={() => editar(() => setDestino(p.id))} />
            ))}
          </View>

          {confirmando ? (
            <View style={piezas.recuadro}>
              <Text style={piezas.texto}>Les llega ahora a {personas(cuantos)} y no se puede deshacer.</Text>
              <View style={piezas.dosBotones}>
                <Button label="Volver" variante="contorno" disabled={enviando} onPress={() => setConfirmando(false)} style={piezas.medio} />
                <Button label={enviando ? 'Mandando…' : 'Sí, mandar'} disabled={enviando} onPress={() => void mandar()} style={piezas.medio} />
              </View>
            </View>
          ) : (
            <Button
              label={cuantos ? `Mandar a ${personas(cuantos)}` : 'Nadie para avisar todavía'}
              icono={<Ionicons name="send-outline" size={18} color={colors.sobreAcento} />}
              disabled={!completa || cuantos === 0}
              onPress={() => setConfirmando(true)}
              style={{ minHeight: 48, paddingVertical: 8 }}
            />
          )}
          {cuantos === 0 ? (
            <Text style={piezas.ayuda}>Les llega a quienes instalaron la app y aceptaron recibir promociones.</Text>
          ) : null}
          {resultado ? <Text accessibilityLiveRegion="polite" style={piezas.exito}>{resultado}</Text> : null}
          {error ? <Text accessibilityLiveRegion="assertive" style={piezas.error}>{error}</Text> : null}
        </Caja>

        <Caja titulo="Así les llega" icono="phone-portrait-outline">
          <View style={styles.notificacion}>
            <Image source={require('../../assets/images/logo.png')} style={styles.logo} />
            <View style={{ flex: 1 }}>
              <View style={piezas.linea}>
                <Text style={styles.detalle}>Sabor y Sazón</Text>
                <Text style={styles.detalle}>ahora</Text>
              </View>
              <Text style={piezas.fuerte}>{titulo.trim() || 'Título'}</Text>
              <Text style={piezas.texto}>{texto.trim() || 'Mensaje'}</Text>
            </View>
          </View>
        </Caja>

        <Caja titulo="Avisos de sellos" icono="gift-outline">
          <Text style={piezas.ayuda}>Salen solos cuando marcás un pedido como entregado o retirado.</Text>
          {avisos.filter((a) => a.dias == null).map((a) => (
            <AvisoSello key={a.id} aviso={a} onGuardado={cargar} />
          ))}
        </Caja>
      </View>

      <View style={[styles.columna, dosColumnas && { flex: 1 }]}>
        <Recordatorio avisos={avisos.filter((a) => a.dias != null)} onGuardado={cargar} />
      </View>
      </View>

      <Caja titulo="Últimos envíos" icono="time-outline">
        {datos.enviadas.length === 0 ? (
          <Text style={piezas.ayuda}>Todavía no mandaste ninguna.</Text>
        ) : (
          <Tabla
            cabeza={['Promoción', 'Cuándo', 'Les llegó a']}
            anchos={[2, 1.3, 1]}
            filas={datos.enviadas.map((e) => ({
              id: e.fecha,
              celdas: [e.titulo, new Date(e.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }), e.personas],
            }))}
          />
        )}
      </Caja>
    </ScrollView>
  );
}

type Borrador = Record<string, { titulo: string; texto: string }>;

// Los tres "te extrañamos": un solo interruptor, los días del primero (los
// otros dos se corren con él) y el texto de cada uno.
function Recordatorio({ avisos, onGuardado }: { avisos: AvisoAutomatico[]; onGuardado: () => Promise<void> }) {
  const [textos, setTextos] = useState<Borrador>({});
  const [correr, setCorrer] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (avisos.length === 0) return null;

  const activo = avisos.some((a) => a.activo);
  const primero = (avisos[0].dias ?? 0) + correr;
  const conCambios = avisos.map((a) => ({ ...a, dias: (a.dias ?? 0) + correr, ...textos[a.id] }));
  const cambiado = conCambios.some((a, i) => a.dias !== avisos[i].dias || a.titulo !== avisos[i].titulo || a.texto !== avisos[i].texto);
  const completo = conCambios.every((a) => a.titulo.trim() && a.texto.trim());

  const guardar = async (cambios: (Partial<AvisoAutomatico> & { id: string })[]) => {
    setGuardando(true);
    setError(null);
    try {
      await Promise.all(cambios.map((c) => guardarAvisoAutomatico(c)));
      await onGuardado();
      return true;
    } catch (err) {
      setError(mensajeError(err, 'No se pudo guardar.'));
      return false;
    } finally {
      setGuardando(false);
    }
  };
  const descartar = () => {
    setTextos({});
    setCorrer(0);
  };

  return (
    <Caja titulo="Recordatorio automático" icono="notifications-outline">
      <View style={piezas.linea}>
        <Text style={[piezas.texto, { flex: 1 }]}>Mandar “te extrañamos” a quien no pide</Text>
        <Interruptor
          etiqueta="Recordatorio automático"
          valor={activo}
          disabled={guardando}
          onCambio={(v) => void guardar(avisos.map((a) => ({ id: a.id, activo: v })))}
        />
      </View>
      {activo ? (
        <>
          <View style={piezas.linea}>
            <Text style={[piezas.texto, { flex: 1 }]}>Primer mensaje, a los</Text>
            <View style={styles.paso}>
              <Pressable accessibilityRole="button" accessibilityLabel="Menos días" onPress={() => primero > 5 && setCorrer(correr - 1)} style={styles.pasoBoton}>
                <Ionicons name="remove" size={18} color={colors.acento} />
              </Pressable>
              <Text style={[piezas.fuerte, { minWidth: 44, textAlign: 'center' }]}>{primero} días</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Más días" onPress={() => primero < 90 && setCorrer(correr + 1)} style={styles.pasoBoton}>
                <Ionicons name="add" size={18} color={colors.acento} />
              </Pressable>
            </View>
          </View>
          {conCambios.map((a) => {
            const pone = (cambio: { titulo?: string; texto?: string }) =>
              setTextos({ ...textos, [a.id]: { titulo: a.titulo, texto: a.texto, ...cambio } });
            return (
              <View key={a.id} style={{ gap: 8 }}>
                <Campo etiqueta={`A los ${a.dias} días`} value={a.titulo} maxLength={40} onChangeText={(titulo) => pone({ titulo })} />
                <TextInput
                  accessibilityLabel={`Mensaje, a los ${a.dias} días`}
                  value={a.texto}
                  onChangeText={(texto) => pone({ texto })}
                  maxLength={120}
                  multiline
                  style={[piezas.campo, styles.mensaje]}
                />
              </View>
            );
          })}
          <Text style={piezas.ayuda}>Después del tercero no les escribe más. Si piden, vuelve a empezar.</Text>
          {cambiado ? (
            <View style={piezas.dosBotones}>
              <Button label="Descartar" variante="contorno" disabled={guardando} onPress={descartar} style={piezas.medio} />
              <Button
                label={guardando ? 'Guardando…' : 'Guardar'}
                disabled={guardando || !completo}
                onPress={() =>
                  void guardar(conCambios.map((a) => ({ id: a.id, dias: a.dias, titulo: a.titulo.trim(), texto: a.texto.trim() }))).then(
                    (ok) => ok && descartar()
                  )
                }
                style={piezas.medio}
              />
            </View>
          ) : null}
        </>
      ) : null}
      {error ? <Text style={piezas.error}>{error}</Text> : null}
    </Caja>
  );
}

function AvisoSello({ aviso, onGuardado }: { aviso: AvisoAutomatico; onGuardado: () => Promise<void> }) {
  const [borrador, setBorrador] = useState<{ titulo: string; texto: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const guardar = async (cambios: Partial<AvisoAutomatico>) => {
    setError(null);
    try {
      await guardarAvisoAutomatico({ id: aviso.id, ...cambios });
      await onGuardado();
      return true;
    } catch (err) {
      setError(mensajeError(err, 'No se pudo guardar.'));
      return false;
    }
  };

  // Un ejemplo de lo que lee la persona.
  const ejemplo = `${aviso.titulo}. ${aviso.texto}`.replace('{faltan}', '3').replaceAll('{premio}', 'una arepa gratis').replace('!.', '!');

  return (
    <View style={{ gap: 10 }}>
      <View style={piezas.linea}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Editar mensaje: ${aviso.nombre}`}
          onPress={() => setBorrador(borrador ? null : { titulo: aviso.titulo, texto: aviso.texto })}
          style={{ flex: 1 }}
        >
          <Text style={[piezas.fuerte, { fontSize: 15 }]}>{aviso.nombre}</Text>
          <Text style={piezas.ayuda}>“{ejemplo}”</Text>
        </Pressable>
        <Interruptor etiqueta={aviso.nombre} valor={aviso.activo} onCambio={(activo) => void guardar({ activo })} />
      </View>
      {borrador ? (
        <>
          <Campo etiqueta="Título" value={borrador.titulo} maxLength={40} onChangeText={(titulo) => setBorrador({ ...borrador, titulo })} />
          <Campo etiqueta="Mensaje" value={borrador.texto} maxLength={120} multiline onChangeText={(texto) => setBorrador({ ...borrador, texto })} />
          <Text style={piezas.ayuda}>{'{faltan} y {premio} se reemplazan solos por los de cada persona.'}</Text>
          <View style={piezas.dosBotones}>
            <Button label="Descartar" variante="contorno" onPress={() => setBorrador(null)} style={piezas.medio} />
            <Button
              label="Guardar"
              disabled={!borrador.titulo.trim() || !borrador.texto.trim()}
              onPress={() =>
                void guardar({ titulo: borrador.titulo.trim(), texto: borrador.texto.trim() }).then((ok) => ok && setBorrador(null))
              }
              style={piezas.medio}
            />
          </View>
        </>
      ) : null}
      {error ? <Text style={piezas.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  columna: { gap: 16, minWidth: 0 },
  notificacion: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDE_CAMPO,
    backgroundColor: '#232327',
  },
  logo: { width: 44, height: 44, borderRadius: 11, backgroundColor: colors.background },
  detalle: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  mensaje: { minHeight: 72, paddingVertical: 11, lineHeight: 24, textAlignVertical: 'top' },
  paso: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: LINEA, borderRadius: 24, backgroundColor: colors.surfaceAlt },
  pasoBoton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
