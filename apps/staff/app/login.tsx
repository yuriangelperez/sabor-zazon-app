import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { supabaseConfigurado } from '@sabor/api-client';
import { Button, colors, Text } from '@sabor/ui';

import { Campo } from '../components/piezas';
import { useSesionStore } from '../stores/useSesionStore';

const logo = require('../assets/images/logo.png');

// RF-14: ingreso de recepción y de la dueña (Supabase Auth).
export default function Login() {
  const { entrar, error } = useSesionStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);

  const onEntrar = async () => {
    if (!email.trim() || !password) return;
    setEnviando(true);
    await entrar(email, password);
    setEnviando(false);
  };

  return (
    <View style={styles.pantalla}>
      <KeyboardAvoidingView style={styles.centro} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.tarjeta}>
          <Image source={logo} style={styles.logo} />
          <Text style={styles.titulo}>Panel del local</Text>
          <Text style={styles.subtitulo}>Entrá con el usuario que te dio la dueña.</Text>

          {!supabaseConfigurado ? (
            <Text style={styles.error}>
              Falta configurar Supabase: completá EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en
              apps/staff/.env y reiniciá la app.
            </Text>
          ) : null}

          <Campo
            etiqueta="Correo"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
          <Campo
            etiqueta="Contraseña"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            onSubmitEditing={onEntrar}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button
            label={enviando ? 'Ingresando…' : 'Ingresar'}
            onPress={onEntrar}
            disabled={enviando || !email.trim() || !password}
            icono={enviando ? <ActivityIndicator color={colors.sobreAcento} /> : undefined}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  centro: { flex: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 24 },
  tarjeta: { width: '100%', maxWidth: 380, alignSelf: 'center', gap: 16 },
  logo: { width: 92, height: 92, borderRadius: 46, alignSelf: 'center' },
  titulo: { color: colors.textPrimary, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  subtitulo: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', marginTop: -10 },
  error: { color: '#F2A29A', fontSize: 14 },
});
