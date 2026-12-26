import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { acentoAlpha, colors, radii, spacing, Text } from '@sabor/ui';

import { BotonMisPedidos } from '../components/BotonMisPedidos';
import { BotonPedido } from '../components/BotonPedido';
import { CarritoFlotante } from '../components/CarritoFlotante';
import { Contenedor } from '../components/Contenedor';
import { BotonEncabezado, Encabezado, Marca } from '../components/Encabezado';
import { EstadoLocalBanner } from '../components/EstadoLocalBanner';
import { ArmaTuArepa } from '../components/inicio/ArmaTuArepa';
import { Contacto } from '../components/inicio/Contacto';
import { InicioApp } from '../components/inicio/InicioApp';
import { LaApp } from '../components/inicio/LaApp';
import { MenuPorCategoria } from '../components/inicio/MenuPorCategoria';
import { Portada } from '../components/inicio/Portada';
import { PedidoEnCursoBanner } from '../components/PedidoEnCursoBanner';
import { LOCAL } from '../constants/local';
import { useEnApp } from '../hooks/useEnApp';
import { useLocal } from '../hooks/useLocal';
import { useProductos } from '../hooks/useProductos';

type Seccion = 'menu' | 'arma' | 'app' | 'contacto';

const SECCIONES: { id: Seccion; label: string; icono: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'menu', label: 'Menú', icono: 'restaurant-outline' },
  { id: 'arma', label: 'Armá el tuyo', icono: 'color-wand-outline' },
  { id: 'app', label: 'La app', icono: 'phone-portrait-outline' },
  { id: 'contacto', label: 'Contacto', icono: 'call-outline' },
];

// En la app instalada el inicio es el menú; en el navegador, la página.
export default function Inicio() {
  return useEnApp() ? <InicioApp /> : <Pagina />;
}

// Página principal: portada, menú completo por categoría, armá tu arepa y
// contacto. Todo se pide desde acá, sin iniciar sesión.
function Pagina() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { productos, cargando, error, refrescar } = useProductos();
  const { config } = useLocal();
  const pagina = useRef<ScrollView>(null);
  const alturas = useRef<Partial<Record<Seccion, number>>>({});
  const [menuAbierto, setMenuAbierto] = useState(false);

  const horario = config ? { apertura: config.horarioApertura, cierre: config.horarioCierre } : LOCAL.horario;
  const esAncho = width > 900;
  const conEnlaces = width >= 1100;

  const irA = (seccion: Seccion) => {
    setMenuAbierto(false);
    pagina.current?.scrollTo({ y: alturas.current[seccion] ?? 0, animated: true });
  };
  const guardarAltura = (seccion: Seccion) => (e: { nativeEvent: { layout: { y: number } } }) => {
    alturas.current[seccion] = e.nativeEvent.layout.y;
  };

  return (
    <View style={styles.pantalla}>
      <Encabezado
        izquierda={
          conEnlaces ? (
            <Marca />
          ) : (
            <BotonEncabezado
              icono={menuAbierto ? 'close' : 'menu'}
              etiqueta={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
              abierto={menuAbierto}
              onPress={() => setMenuAbierto((v) => !v)}
            />
          )
        }
        centro={
          conEnlaces ? (
            <View style={styles.enlaces}>
              {SECCIONES.map((s) => (
                <Pressable key={s.id} accessibilityRole="link" onPress={() => irA(s.id)} style={styles.enlace}>
                  <Text style={styles.enlaceTexto}>{s.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Marca compacta={width < 640} />
          )
        }
        derecha={
          <View style={styles.derecha}>
            {width >= 640 ? <BotonMisPedidos /> : null}
            <BotonPedido conTexto={esAncho} />
          </View>
        }
      />

      <View style={{ flex: 1 }}>
        <ScrollView ref={pagina} contentContainerStyle={{ paddingBottom: insets.bottom }} keyboardShouldPersistTaps="handled">
          <EstadoLocalBanner />
          <PedidoEnCursoBanner style={styles.pedidoEnCurso} />
          <Portada onVerMenu={() => irA('menu')} />

          <View onLayout={guardarAltura('menu')}>
            <Contenedor style={styles.seccion}>
              <MenuPorCategoria productos={productos} cargando={cargando} error={error} onReintentar={refrescar} />
            </Contenedor>
          </View>

          <View onLayout={guardarAltura('arma')} style={productos.length > 0 ? styles.franja : undefined}>
            <Contenedor style={productos.length > 0 ? styles.seccion : undefined}>
              <ArmaTuArepa productos={productos} ancho={esAncho} />
            </Contenedor>
          </View>

          <Contenedor style={{ paddingTop: 64 }}>
            <View style={styles.directo}>
              <Ionicons name="pricetag-outline" size={32} color={colors.acento} />
              <Text accessibilityRole="header" style={styles.directoTitulo}>
                ¡Pedí directo y ahorrá un 20%!
              </Text>
              <Text style={styles.directoTexto}>
                Comprando acá evitás las comisiones de las apps de delivery: pagás un 20% menos que en PedidosYa.
              </Text>
            </View>
          </Contenedor>

          <View onLayout={guardarAltura('app')}>
            <Contenedor style={{ paddingTop: 64 }}>
              <LaApp ancho={esAncho} />
            </Contenedor>
          </View>

          <View onLayout={guardarAltura('contacto')}>
            <Contenedor style={styles.seccion}>
              <Contacto horario={horario} ancho={width > 1000} />
            </Contenedor>
          </View>

          <View style={styles.pie}>
            <Text style={styles.pieTexto}>{LOCAL.eslogan}</Text>
            <Text style={styles.pieTexto}>
              © {new Date().getFullYear()} {LOCAL.nombre}
            </Text>
          </View>
        </ScrollView>

        {menuAbierto && !conEnlaces ? (
          <View style={styles.desplegable}>
            {SECCIONES.map((s) => (
              <Pressable key={s.id} accessibilityRole="link" onPress={() => irA(s.id)} style={styles.desplegableItem}>
                <Ionicons name={s.icono} size={20} color={colors.acento} />
                <Text style={styles.enlaceTexto}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <CarritoFlotante />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  enlaces: { flexDirection: 'row', gap: 30 },
  enlace: { minHeight: 44, justifyContent: 'center' },
  enlaceTexto: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  derecha: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  desplegable: {
    position: 'absolute',
    left: spacing.md,
    top: spacing.sm,
    width: 250,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    boxShadow: '0 16px 40px rgba(0,0,0,0.6)',
    zIndex: 30,
  },
  desplegableItem: { minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pedidoEnCurso: { paddingVertical: spacing.md },
  seccion: { paddingVertical: 64 },
  franja: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: '#0f0f11' },
  directo: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: acentoAlpha(0.06),
  },
  directoTitulo: { color: colors.textPrimary, fontSize: 27, lineHeight: 36, fontWeight: '700', textAlign: 'center' },
  directoTexto: { color: colors.textSecondary, fontSize: 16, lineHeight: 25, textAlign: 'center', maxWidth: 560 },
  pie: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 22,
    paddingBottom: 100,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  pieTexto: { color: colors.textSecondary, fontSize: 14 },
});
