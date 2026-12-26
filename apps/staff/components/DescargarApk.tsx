import { Image, Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Text, useInstalacion } from '@sabor/ui';

import { Caja } from './Caja';
import { piezas } from './piezas';

// El archivo está en public/app; el QR (assets/images/qr-apk.png) apunta ahí.
const APK = 'https://panel.saborysazon.xyz/panel/app/panel-sabor-y-sazon.apk';

// La app de Android del panel, para bajarla desde el navegador. Después se
// actualiza sola (scripts/actualizacion-apk.mjs).
export function DescargarApk() {
  const { equipo } = useInstalacion();
  if (Platform.OS !== 'web' || equipo === 'iphone') return null;
  const enCelular = equipo === 'android';
  return (
    <Caja titulo="App para Android" icono="logo-android">
      <Text style={piezas.ayuda}>Avisa de los pedidos nuevos con la app cerrada y se actualiza sola.</Text>
      {enCelular ? null : (
        <View style={styles.qr}>
          <Image source={require('../assets/images/qr-apk.png')} style={styles.imagen} accessibilityLabel="Código QR para descargar la app" />
          <Text style={[piezas.texto, { flex: 1 }]}>Escaneá el código con la cámara del celular donde la quieras instalar.</Text>
        </View>
      )}
      <Button
        label={enCelular ? 'Descargar la app' : 'Descargar el APK en esta compu'}
        variante={enCelular ? undefined : 'contorno'}
        icono={<Ionicons name="download-outline" size={20} color={enCelular ? colors.sobreAcento : colors.acento} />}
        onPress={() => window.location.assign(APK)}
        style={styles.boton}
      />
      <Text style={piezas.ayuda}>
        Al terminar la descarga, abrí el archivo y tocá “Instalar”. La primera vez, Android te pide permitir las instalaciones desde el navegador.
      </Text>
    </Caja>
  );
}

const styles = StyleSheet.create({
  qr: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  imagen: { width: 132, height: 132, borderRadius: 8 },
  boton: { minHeight: 48, paddingVertical: 8 },
});
