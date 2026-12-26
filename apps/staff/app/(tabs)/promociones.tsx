import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AvisoAutomatico, Promociones as DatosPromociones, PublicoPromocion } from '@sabor/types';
import { getAvisosAutomaticos, getPromociones, guardarAvisoAutomatico, lanzarPromocion, mensajeError } from '@sabor/api-client';
import { acentoAlpha, Button, Chip, colors, radii, spacing, Switch, Text, TextInput } from '@sabor/ui';

import { Caja } from '../../components/Caja';

const PUBLICOS: { id: PublicoPromocion; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'sin_pedir', label: 'Hace 15 días que no piden' },
  { id: 'falta_uno', label: 'Les falta 1 sello' },
];
const personas = (n: number) => (n === 1 ? '1 persona' : `${n} personas`);

// Solo la dueña: mandar una promoción a quienes tienen la app y editar los
// mensajes que salen solos.
export default function Promociones() {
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

  if (!datos) {
    return error ? (
      <Text style={[styles.error, { padding: spacing.md }]}>{error}</Text>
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
    <ScrollView style={styles.pantalla} contentContainerStyle={styles.contenido}>
      <View style={styles.columna}>
        <Caja titulo="Mandar una promoción" icono="megaphone-outline">
          <Campo etiqueta="Título" valor={titulo} max={40} placeholder="Ej: Tequeños en promoción" onChange={(v) => editar(() => setTitulo(v))} />
          <Campo etiqueta="Mensaje" valor={texto} max={120} lineas placeholder="Ej: 8 tequeños con salsa de ajo por $10.499." onChange={(v) => editar(() => setTexto(v))} />
          <Text style={styles.etiqueta}>A quién</Text>
          <View style={styles.chips}>
            {PUBLICOS.map((p) => (
              <Chip key={p.id} label={`${p.label} (${datos.publico[p.id]})`} selected={destino === p.id} onPress={() => editar(() => setDestino(p.id))} />
            ))}
          </View>

          {confirmando ? (
            <View style={styles.confirmar}>
              <Text style={styles.texto}>Les llega ahora a {personas(cuantos)} y no se puede deshacer.</Text>
              <View style={styles.fila}>
                <Button label="Volver" variante="contorno" disabled={enviando} onPress={() => setConfirmando(false)} style={styles.accion} />
                <Button label={enviando ? 'Mandando…' : 'Sí, mandar'} disabled={enviando} onPress={() => void mandar()} style={styles.accion} />
              </View>
            </View>
          ) : (
            <Button
              label={cuantos ? `Mandar a ${personas(cuantos)}` : 'Nadie para avisar todavía'}
              icono={<Ionicons name="send-outline" size={18} color={colors.sobreAcento} />}
              disabled={!completa || cuantos === 0}
              onPress={() => setConfirmando(true)}
            />
          )}
          {cuantos === 0 ? (
            <Text style={styles.ayuda}>Les llega a quienes instalaron la app y aceptaron recibir promociones.</Text>
          ) : null}
          {resultado ? <Text accessibilityLiveRegion="polite" style={styles.exito}>{resultado}</Text> : null}
          {error ? <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text> : null}
        </Caja>

        <Caja titulo="Así les llega" icono="phone-portrait-outline">
          <View style={styles.notificacion}>
            <Image source={require('../../assets/images/logo.png')} style={styles.logo} />
            <View style={{ flex: 1 }}>
              <Text style={styles.ayuda}>Sabor y Sazón</Text>
              <Text style={styles.fuerte}>{titulo.trim() || 'Título'}</Text>
              <Text style={styles.texto}>{texto.trim() || 'Mensaje'}</Text>
            </View>
          </View>
        </Caja>

        <Caja titulo="Últimos envíos" icono="time-outline">
          {datos.enviadas.length === 0 ? <Text style={styles.ayuda}>Todavía no mandaste ninguna.</Text> : null}
          {datos.enviadas.map((e) => (
            <View key={e.fecha} style={styles.envio}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fuerte}>{e.titulo}</Text>
                <Text style={styles.ayuda}>{new Date(e.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}</Text>
              </View>
              <Text style={styles.texto}>{personas(e.personas)}</Text>
            </View>
          ))}
        </Caja>
      </View>

      <View style={styles.columna}>
        <Caja titulo="Avisos de sellos" icono="gift-outline">
          <Text style={styles.ayuda}>Salen solos cuando marcás un pedido como entregado o retirado.</Text>
          {avisos.filter((a) => a.dias == null).map((a) => (
            <AvisoEditable key={a.id} aviso={a} onGuardado={cargar} />
          ))}
          <Text style={styles.ayuda}>{'{faltan} y {premio} se reemplazan solos por los de cada persona.'}</Text>
        </Caja>
        <Caja titulo="Te extrañamos" icono="notifications-outline">
          <Text style={styles.ayuda}>
            Para quien hace mucho que no pide. Después del último no les escribe más, y si piden vuelve a empezar.
          </Text>
          {avisos.filter((a) => a.dias != null).map((a) => (
            <AvisoEditable key={a.id} aviso={a} onGuardado={cargar} />
          ))}
        </Caja>
      </View>
    </ScrollView>
  );
}

function AvisoEditable({ aviso, onGuardado }: { aviso: AvisoAutomatico; onGuardado: () => Promise<void> }) {
  const [borrador, setBorrador] = useState<{ titulo: string; texto: string; dias: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dias = Number(borrador?.dias);
  const valido =
    borrador != null && borrador.titulo.trim() !== '' && borrador.texto.trim() !== '' && (aviso.dias == null || (dias >= 1 && dias <= 365));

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

  return (
    <View style={styles.aviso}>
      <View style={styles.fila}>
        <View style={{ flex: 1 }}>
          <Text style={styles.ayuda}>{aviso.dias == null ? aviso.nombre : `A los ${aviso.dias} días`}</Text>
          <Text style={styles.fuerte}>{aviso.titulo}</Text>
          <Text style={styles.texto}>{aviso.texto}</Text>
        </View>
        <Switch
          accessibilityLabel={aviso.nombre}
          value={aviso.activo}
          onValueChange={(activo) => void guardar({ activo })}
          trackColor={{ true: colors.acento, false: colors.borderStrong }}
        />
      </View>
      {borrador ? (
        <>
          {aviso.dias != null ? (
            <Campo etiqueta="Días sin pedir" valor={borrador.dias} max={3} numerico onChange={(v) => setBorrador({ ...borrador, dias: v.replace(/\D/g, '') })} />
          ) : null}
          <Campo etiqueta="Título" valor={borrador.titulo} max={40} onChange={(v) => setBorrador({ ...borrador, titulo: v })} />
          <Campo etiqueta="Mensaje" valor={borrador.texto} max={120} lineas onChange={(v) => setBorrador({ ...borrador, texto: v })} />
          <View style={styles.fila}>
            <Button label="Descartar" variante="contorno" onPress={() => setBorrador(null)} style={styles.accion} />
            <Button
              label="Guardar"
              disabled={!valido}
              onPress={() =>
                void guardar({
                  titulo: borrador.titulo.trim(),
                  texto: borrador.texto.trim(),
                  ...(aviso.dias == null ? {} : { dias }),
                }).then((ok) => ok && setBorrador(null))
              }
              style={styles.accion}
            />
          </View>
        </>
      ) : (
        <Text
          accessibilityRole="button"
          onPress={() => setBorrador({ titulo: aviso.titulo, texto: aviso.texto, dias: String(aviso.dias ?? '') })}
          style={styles.enlace}
        >
          Editar mensaje
        </Text>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function Campo({
  etiqueta,
  valor,
  max,
  lineas,
  numerico,
  placeholder,
  onChange,
}: {
  etiqueta: string;
  valor: string;
  max: number;
  lineas?: boolean;
  numerico?: boolean;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        value={valor}
        onChangeText={onChange}
        maxLength={max}
        multiline={lineas}
        keyboardType={numerico ? 'number-pad' : 'default'}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, lineas && { minHeight: 76, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    paddingBottom: spacing.xl,
    maxWidth: 1200,
  },
  columna: { flexGrow: 1, flexShrink: 1, flexBasis: 330, gap: spacing.md, minWidth: 0 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  etiqueta: { color: colors.textSecondary, fontSize: 13, fontWeight: '500' },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontSize: 15,
  },
  confirmar: {
    gap: spacing.sm,
    padding: 12,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: acentoAlpha(0.45),
    backgroundColor: acentoAlpha(0.08),
  },
  accion: { flex: 1, minHeight: 46, paddingVertical: 8, paddingHorizontal: spacing.sm },
  notificacion: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surfaceAlt },
  logo: { width: 44, height: 44, borderRadius: 11 },
  envio: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  aviso: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  enlace: { alignSelf: 'flex-start', color: colors.acento, fontSize: 14, fontWeight: '600', paddingVertical: 8 },
  texto: { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
  fuerte: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  ayuda: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  exito: { color: '#5CC98A', fontSize: 14, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 14 },
});
