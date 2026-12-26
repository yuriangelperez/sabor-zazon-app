import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  entrarConCodigo,
  entrarConGoogle,
  googleActivado,
  guardarMisDatos,
  mensajeError,
  pedirCodigo,
  terminarIngresoGoogle,
} from '@sabor/api-client';
import { Button, colors, radii, spacing, Text, TextInput } from '@sabor/ui';

import { useCuentaStore } from '../../stores/useCuentaStore';

const LARGO_CODIGO = 6;
const ESPERA_REENVIO_S = 60;

// Ingreso de la app: correo → código → nombre y celular (la primera vez).
export default function Entrar() {
  const insets = useSafeAreaInsets();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { conSesion, cuenta, cargar } = useCuentaStore();
  const [conGoogle, setConGoogle] = useState(false);
  const [correo, setCorreo] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [espera, setEspera] = useState(0);
  const [nombre, setNombre] = useState('');
  const [celular, setCelular] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') void googleActivado().then(setConGoogle);
  }, []);

  const hacer = async (tarea: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      await tarea();
    } catch (err) {
      setError(traducir(err));
    } finally {
      setOcupado(false);
    }
  };

  // Vuelta desde Google.
  useEffect(() => {
    if (code) void hacer(() => terminarIngresoGoogle(code).then(cargar));
  }, [code]);

  // Segundos para poder pedir otro código.
  useEffect(() => {
    if (espera <= 0) return;
    const reloj = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(reloj);
  }, [espera]);

  useEffect(() => {
    if (!cuenta) return;
    if (cuenta.nombre && cuenta.celular) router.replace('/');
    else if (cuenta.nombre) setNombre(cuenta.nombre);
  }, [cuenta]);

  const mandarCodigo = () =>
    hacer(async () => {
      if (!/^\S+@\S+\.\S+$/.test(correo.trim())) throw new Error('Escribí un correo válido.');
      await pedirCodigo(correo);
      setCodigo('');
      setEnviado(true);
      setEspera(ESPERA_REENVIO_S);
    });

  const confirmarCodigo = (valor: string) =>
    hacer(async () => {
      await entrarConCodigo(correo, valor);
      await cargar();
    });

  // Se puede escribir o pegar: con los 6 números entra solo.
  const cambiarCodigo = (valor: string) => {
    const limpio = valor.replace(/\D/g, '').slice(0, LARGO_CODIGO);
    setCodigo(limpio);
    setError(null);
    if (limpio.length === LARGO_CODIGO && limpio !== codigo) void confirmarCodigo(limpio);
  };

  const guardar = () =>
    hacer(async () => {
      if (!nombre.trim() || celular.replace(/\D/g, '').length < 8) throw new Error('Escribí tu nombre y un celular válido.');
      await guardarMisDatos(nombre, celular);
      await cargar();
    });

  const aviso = error ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {error}
    </Text>
  ) : null;
  const girando = ocupado ? <ActivityIndicator color={colors.sobreAcento} /> : undefined;

  let paso;
  if (conSesion && !cuenta) {
    paso = (
      <>
        <Titulo titulo="Abriendo tu cuenta" texto="Un momento." />
        {error ? aviso : <ActivityIndicator color={colors.acento} />}
        <Button label="Probar de nuevo" variante="contorno" onPress={() => void hacer(cargar)} />
      </>
    );
  } else if (cuenta) {
    paso = (
      <>
        <Titulo titulo="Un dato más" texto="Así sabemos a quién entregarle el pedido." />
        <Campo etiqueta="Tu nombre" valor={nombre} onChange={setNombre} placeholder="Como querés que te llamemos" autoComplete="name" />
        <Campo etiqueta="Tu celular" valor={celular} onChange={setCelular} placeholder="11 2345 6789" autoComplete="tel" teclado="phone-pad" />
        {aviso}
        <Button label="Continuar" onPress={() => void guardar()} disabled={ocupado} icono={girando} style={styles.boton} />
      </>
    );
  } else if (enviado) {
    paso = (
      <>
        <Titulo titulo="Revisá tu correo" texto={`Te mandamos un código de ${LARGO_CODIGO} números a ${correo.trim()}. Si no lo ves, mirá en spam.`} />
        <View style={styles.campo}>
          <Text style={styles.etiqueta}>Código</Text>
          <TextInput
            value={codigo}
            onChangeText={cambiarCodigo}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            accessibilityLabel="Código"
            placeholder="000000"
            placeholderTextColor={colors.textMuted}
            autoFocus
            style={[styles.input, styles.codigo]}
          />
        </View>
        {aviso}
        <Button
          label={ocupado ? 'Entrando…' : 'Confirmar'}
          onPress={() => void confirmarCodigo(codigo)}
          disabled={ocupado || codigo.length < LARGO_CODIGO}
          icono={girando}
          style={styles.boton}
        />
        <Button
          label={espera > 0 ? `Mandar otro código en ${espera} s` : 'Mandar otro código'}
          variante="contorno"
          onPress={() => void mandarCodigo()}
          disabled={ocupado || espera > 0}
        />
        <Button label="Cambiar el correo" variante="contorno" onPress={() => { setEnviado(false); setError(null); }} />
      </>
    );
  } else {
    paso = (
      <>
        <Titulo titulo="Entrá a tu cuenta" texto="Ahí quedan tus pedidos, tus direcciones y tus sellos." />
        {conGoogle ? (
          <>
            <Button
              label="Continuar con Google"
              variante="contorno"
              onPress={() => void hacer(() => entrarConGoogle(`${window.location.origin}/entrar`))}
              disabled={ocupado}
              icono={<Ionicons name="logo-google" size={20} color={colors.acento} />}
              style={styles.boton}
            />
            <Text style={styles.texto}>O con tu correo</Text>
          </>
        ) : null}
        <Campo
          etiqueta="Tu correo"
          valor={correo}
          onChange={setCorreo}
          placeholder="nombre@correo.com"
          autoComplete="email"
          teclado="email-address"
          onEnviar={() => void mandarCodigo()}
        />
        {aviso}
        <Button
          label={ocupado ? 'Enviando…' : 'Mandame un código'}
          onPress={() => void mandarCodigo()}
          disabled={ocupado}
          icono={girando ?? <Ionicons name="mail-outline" size={20} color={colors.sobreAcento} />}
          style={styles.boton}
        />
        <Text accessibilityRole="link" onPress={() => router.push('/privacidad')} style={styles.privacidad}>
          Cómo cuidamos tus datos
        </Text>
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.pantalla} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.contenido, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + spacing.lg }]}
        keyboardShouldPersistTaps="handled"
      >
        <Image source={require('../../assets/images/branding/logo.png')} style={styles.logo} accessibilityLabel="Sabor y Sazón" />
        {paso}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Supabase contesta en inglés.
function traducir(err: unknown): string {
  const mensaje = mensajeError(err, 'No pudimos entrar. Probá de nuevo.');
  if (/expired|invalid.*(token|otp)|otp.*invalid/i.test(mensaje)) return 'Ese código no es correcto o ya venció. Pedí otro.';
  if (/rate limit|only request this after|too many/i.test(mensaje)) return 'Pediste varios códigos seguidos. Esperá un minuto y probá de nuevo.';
  if (/sending|smtp|email.*(provider|disabled)|not allowed/i.test(mensaje)) return 'No pudimos mandar el correo. Probá más tarde.';
  return mensaje;
}

function Titulo({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
      <Text accessibilityRole="header" style={styles.titulo}>
        {titulo}
      </Text>
      <Text style={styles.texto}>{texto}</Text>
    </View>
  );
}

interface CampoProps {
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete: 'name' | 'tel' | 'email';
  teclado?: 'phone-pad' | 'email-address';
  onEnviar?: () => void;
}

function Campo({ etiqueta, valor, onChange, placeholder, autoComplete, teclado, onEnviar }: CampoProps) {
  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <TextInput
        value={valor}
        onChangeText={onChange}
        onSubmitEditing={onEnviar}
        accessibilityLabel={etiqueta}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoComplete={autoComplete}
        autoCapitalize={autoComplete === 'name' ? 'words' : 'none'}
        keyboardType={teclado}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  privacidad: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', textDecorationLine: 'underline', paddingVertical: spacing.sm },
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { flexGrow: 1, width: '100%', maxWidth: 460, alignSelf: 'center', paddingHorizontal: spacing.lg, gap: spacing.md },
  logo: { width: 128, height: 128, borderRadius: 64, alignSelf: 'center', marginBottom: spacing.lg },
  titulo: { color: colors.textPrimary, fontSize: 28, lineHeight: 38, fontWeight: '700' },
  texto: { color: colors.textSecondary, fontSize: 15, lineHeight: 23 },
  campo: { gap: 6 },
  etiqueta: { color: colors.textSecondary, fontSize: 14 },
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    fontSize: 16,
  },
  codigo: { minHeight: 60, fontSize: 26, letterSpacing: 10, textAlign: 'center' },
  boton: { minHeight: 54 },
  error: { color: '#f2a29a', fontSize: 14 },
});
