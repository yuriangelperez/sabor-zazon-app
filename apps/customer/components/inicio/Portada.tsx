import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Linking, StyleSheet, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, spacing, Text } from '@sabor/ui';

import { USAR_DRIVER_NATIVO } from '../../constants/animacion';
import { LOCAL, whatsappUrl } from '../../constants/local';
import { useMovimientoReducido } from '../../hooks/useMovimientoReducido';

const TRAMA = require('../../assets/images/dibujos/trama.png');
const TRAMA_ANCHO = 340;
const TRAMA_ALTO = 280;

const PALABRAS = ['en arepas', 'en empanadas', 'en tequeños', 'en tu mesa'];

interface Dibujo {
  id: string;
  imagen: ImageSourcePropType;
  proporcion: number; // ancho / alto
  ancho: { chico: number; grande: number };
  lugar: { chico: object; grande: object };
}

const DIBUJOS: Dibujo[] = [
  {
    id: 'arepa',
    imagen: require('../../assets/images/dibujos/arepa.png'),
    proporcion: 644 / 606,
    ancho: { chico: 150, grande: 250 },
    lugar: { chico: { left: '50%', marginLeft: -172, top: 24 }, grande: { left: '50%', marginLeft: -590, top: '9%' } },
  },
  {
    id: 'empanada',
    imagen: require('../../assets/images/dibujos/empanada.png'),
    proporcion: 644 / 490,
    ancho: { chico: 158, grande: 280 },
    lugar: { chico: { left: '50%', marginLeft: 14, top: 44 }, grande: { left: '50%', marginLeft: 320, top: '10%' } },
  },
  {
    id: 'tequenos',
    imagen: require('../../assets/images/dibujos/tequenos.png'),
    proporcion: 644 / 524,
    ancho: { chico: 140, grande: 230 },
    lugar: { chico: { left: '50%', marginLeft: -158, bottom: 24 }, grande: { left: '50%', marginLeft: -530, bottom: '6%' } },
  },
  {
    id: 'salsa',
    imagen: require('../../assets/images/dibujos/salsa.png'),
    proporcion: 644 / 528,
    ancho: { chico: 104, grande: 160 },
    lugar: { chico: { left: '50%', marginLeft: 40, bottom: 40 }, grande: { left: '50%', marginLeft: 380, bottom: '12%' } },
  },
];

// Portada: dibujos de la comida alrededor del título, sobre fondo negro.
export function Portada({ onVerMenu }: { onVerMenu: () => void }) {
  const { width } = useWindowDimensions();
  const quieto = useMovimientoReducido();
  // Entre estos anchos los dibujos se achican para no tapar el título.
  const grande = width > 1000;
  const escala = grande ? Math.min(1, width / 1280) : 1;

  return (
    <View style={styles.portada}>
      <Trama quieto={quieto} />
      {DIBUJOS.map((d, i) => (
        <DibujoAnimado key={d.id} dibujo={d} orden={i} grande={grande} escala={escala} quieto={quieto} />
      ))}
      <View style={[styles.contenido, grande ? styles.contenidoGrande : styles.contenidoChico]}>
        <View accessible accessibilityRole="header" accessibilityLabel="El auténtico sabor venezolano en tu mesa" style={styles.titulos}>
          <Text style={[styles.titulo, grande && styles.tituloGrande]}>El auténtico sabor venezolano</Text>
          <PalabraQueRota grande={grande} quieto={quieto} />
        </View>
        <Text style={styles.subtitulo}>Disfrutá de las mejores arepas, empanadas y tequeños preparados como en Venezuela.</Text>
        <View style={styles.botones}>
          <Button
            label="Ver menú"
            onPress={onVerMenu}
            icono={<Ionicons name="restaurant-outline" size={20} color={colors.sobreAcento} />}
          />
          <Button
            label="Comunicarse"
            onPress={() => void Linking.openURL(whatsappUrl(LOCAL.whatsapps[0].numero))}
            icono={<Ionicons name="logo-whatsapp" size={20} color={colors.sobreAcento} />}
            style={{ backgroundColor: colors.whatsapp }}
          />
        </View>
      </View>
    </View>
  );
}

// Las palabras se turnan debajo del título. Con movimiento reducido queda fija.
function PalabraQueRota({ grande, quieto }: { grande: boolean; quieto: boolean }) {
  const [indice, setIndice] = useState(0);
  const paso = useRef(new Animated.Value(0)).current; // 0 abajo, 1 en su lugar, 2 arriba

  useEffect(() => {
    if (quieto) return;
    paso.setValue(0);
    const animacion = Animated.sequence([
      Animated.timing(paso, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: USAR_DRIVER_NATIVO }),
      Animated.delay(1700),
      Animated.timing(paso, { toValue: 2, duration: 320, easing: Easing.in(Easing.cubic), useNativeDriver: USAR_DRIVER_NATIVO }),
    ]);
    animacion.start(({ finished }) => {
      if (finished) setIndice((i) => (i + 1) % PALABRAS.length);
    });
    return () => animacion.stop();
  }, [indice, quieto, paso]);

  const alto = grande ? 76 : 50;
  return (
    <View style={{ height: alto, overflow: 'hidden', alignSelf: 'stretch' }}>
      <Animated.View
        style={
          quieto
            ? undefined
            : {
                opacity: paso.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
                transform: [{ translateY: paso.interpolate({ inputRange: [0, 1, 2], outputRange: [alto, 0, -alto] }) }],
              }
        }
      >
        <Text style={[styles.titulo, grande && styles.tituloGrande, { color: colors.acento }]} numberOfLines={1}>
          {quieto ? 'en tu mesa' : PALABRAS[indice]}
        </Text>
      </Animated.View>
    </View>
  );
}

interface DibujoAnimadoProps {
  dibujo: Dibujo;
  orden: number;
  grande: boolean;
  escala: number;
  quieto: boolean;
}

// Cae al entrar y después flota despacio.
function DibujoAnimado({ dibujo, orden, grande, escala, quieto }: DibujoAnimadoProps) {
  const caida = useRef(new Animated.Value(0)).current;
  const flote = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (quieto) {
      caida.setValue(1);
      flote.setValue(0.5);
      return;
    }
    const entrada = Animated.spring(caida, {
      toValue: 1,
      friction: 6,
      tension: 38,
      delay: 150 + orden * 140,
      useNativeDriver: USAR_DRIVER_NATIVO,
    });
    const suave = { duration: 3600, easing: Easing.inOut(Easing.sin), useNativeDriver: USAR_DRIVER_NATIVO };
    const vaiven = Animated.loop(
      Animated.sequence([Animated.timing(flote, { toValue: 1, ...suave }), Animated.timing(flote, { toValue: 0, ...suave })])
    );
    entrada.start();
    vaiven.start();
    return () => {
      entrada.stop();
      vaiven.stop();
    };
  }, [caida, flote, orden, quieto]);

  const ancho = grande ? dibujo.ancho.grande * escala : dibujo.ancho.chico;
  const lugar = grande ? dibujo.lugar.grande : dibujo.lugar.chico;
  const margen = 'marginLeft' in lugar ? Number(lugar.marginLeft) * (grande ? escala : 1) : 0;
  const sentido = orden % 2 === 0 ? 1 : -1;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.dibujo,
        lugar,
        { width: ancho, height: ancho / dibujo.proporcion, marginLeft: margen },
        {
          opacity: caida.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: caida.interpolate({ inputRange: [0, 1], outputRange: [-420, 0] }) },
            { translateY: flote.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] }) },
            { rotate: flote.interpolate({ inputRange: [0, 1], outputRange: [`${-2.5 * sentido}deg`, `${2.5 * sentido}deg`] }) },
          ],
        },
      ]}
    >
      <Image source={dibujo.imagen} style={styles.dibujoImagen} resizeMode="contain" accessible={false} />
    </Animated.View>
  );
}

// Fondo de arepas y tequeños apenas visible, que se desliza en diagonal.
function Trama({ quieto }: { quieto: boolean }) {
  const avance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (quieto) return;
    const animacion = Animated.loop(
      Animated.timing(avance, { toValue: 1, duration: 45_000, easing: Easing.linear, useNativeDriver: USAR_DRIVER_NATIVO })
    );
    animacion.start();
    return () => animacion.stop();
  }, [avance, quieto]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.trama,
        {
          transform: [
            { translateX: avance.interpolate({ inputRange: [0, 1], outputRange: [0, TRAMA_ANCHO] }) },
            { translateY: avance.interpolate({ inputRange: [0, 1], outputRange: [0, TRAMA_ALTO] }) },
          ],
        },
      ]}
    >
      <Image source={TRAMA} resizeMode="repeat" style={styles.dibujoImagen} accessible={false} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  portada: {
    overflow: 'hidden',
    borderBottomWidth: 2,
    borderBottomColor: colors.acento,
    backgroundColor: '#0b0b0c',
  },
  trama: { position: 'absolute', left: -TRAMA_ANCHO, top: -TRAMA_ALTO, right: 0, bottom: 0, opacity: 0.11 },
  dibujo: { position: 'absolute' },
  dibujoImagen: { width: '100%', height: '100%' },
  contenido: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  contenidoGrande: { paddingVertical: 112 },
  contenidoChico: { paddingTop: 200, paddingBottom: 190 },
  titulos: { alignItems: 'center', maxWidth: 640 },
  titulo: { color: '#ffffff', fontSize: 34, lineHeight: 42, fontWeight: '700', textAlign: 'center' },
  tituloGrande: { fontSize: 56, lineHeight: 66 },
  subtitulo: { color: '#e4e4e7', fontSize: 17, lineHeight: 27, textAlign: 'center', maxWidth: 460 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 6 },
});
