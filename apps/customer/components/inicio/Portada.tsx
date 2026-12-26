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

const LINEAS = [['El', 'auténtico'], ['sabor', 'venezolano']];
const FINALES = ['en arepas', 'en empanadas', 'en tequeños', 'en tu mesa'];

// Cada dibujo tiene un ancho según la pantalla y se ubica desde el centro,
// sin pegarse al borde. Abajo de 900 px van arriba y abajo del título.
interface Dibujo {
  id: string;
  imagen: ImageSourcePropType;
  proporcion: number; // ancho / alto
  lado: 'left' | 'right';
  grande: { vw: number; maximo: number; margen: number; alCentro: number; alto: { top?: `${number}%`; bottom?: `${number}%` } };
  chico: { ancho: number; alCentro: number; alto: { top?: number; bottom?: number } };
}

const DIBUJOS: Dibujo[] = [
  {
    id: 'arepa',
    imagen: require('../../assets/images/dibujos/arepa.png'),
    proporcion: 644 / 606,
    lado: 'left',
    grande: { vw: 0.23, maximo: 290, margen: 0.015, alCentro: 610, alto: { top: '9%' } },
    chico: { ancho: 158, alCentro: 176, alto: { top: 28 } },
  },
  {
    id: 'empanada',
    imagen: require('../../assets/images/dibujos/empanada.png'),
    proporcion: 644 / 490,
    lado: 'right',
    grande: { vw: 0.23, maximo: 290, margen: 0.015, alCentro: 620, alto: { top: '10%' } },
    chico: { ancho: 160, alCentro: 176, alto: { top: 46 } },
  },
  {
    id: 'tequenos',
    imagen: require('../../assets/images/dibujos/tequenos.png'),
    proporcion: 644 / 524,
    lado: 'left',
    grande: { vw: 0.21, maximo: 250, margen: 0.04, alCentro: 540, alto: { bottom: '7%' } },
    chico: { ancho: 150, alCentro: 158, alto: { bottom: 28 } },
  },
  {
    id: 'salsa',
    imagen: require('../../assets/images/dibujos/salsa.png'),
    proporcion: 644 / 528,
    lado: 'right',
    grande: { vw: 0.13, maximo: 160, margen: 0.07, alCentro: 540, alto: { bottom: '13%' } },
    chico: { ancho: 104, alCentro: 140, alto: { bottom: 42 } },
  },
];

// Portada: dibujos de la comida alrededor del título, sobre fondo negro.
export function Portada({ onVerMenu }: { onVerMenu: () => void }) {
  const { width } = useWindowDimensions();
  const quieto = useMovimientoReducido();
  const grande = width > 900;
  const tamano = Math.min(60, Math.max(Math.min(34, width * 0.09), width * 0.05));

  return (
    <View style={styles.portada}>
      <Trama quieto={quieto} />
      {DIBUJOS.map((d, i) => (
        <DibujoAnimado key={d.id} dibujo={d} orden={i} pantalla={width} grande={grande} quieto={quieto} />
      ))}
      <View style={[styles.contenido, grande ? styles.contenidoGrande : styles.contenidoChico]}>
        <View accessible accessibilityRole="header" accessibilityLabel="El auténtico sabor venezolano en tu mesa" style={styles.titulos}>
          {LINEAS.map((palabras, linea) => (
            <View key={linea} style={[styles.linea, { gap: tamano * 0.26 }]}>
              {palabras.map((palabra, i) => (
                <PalabraQueEntra key={palabra} palabra={palabra} orden={linea * 2 + i} tamano={tamano} quieto={quieto} />
              ))}
            </View>
          ))}
          <FinalQueRota tamano={tamano} quieto={quieto} />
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

const letra = (tamano: number) => ({ fontSize: tamano, lineHeight: tamano * 1.15 });

function PalabraQueEntra({ palabra, orden, tamano, quieto }: { palabra: string; orden: number; tamano: number; quieto: boolean }) {
  const entrada = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (quieto) {
      entrada.setValue(1);
      return;
    }
    const animacion = Animated.timing(entrada, {
      toValue: 1,
      duration: 700,
      delay: orden * 100,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: USAR_DRIVER_NATIVO,
    });
    animacion.start();
    return () => animacion.stop();
  }, [entrada, orden, quieto]);

  return (
    <Animated.View
      style={{
        opacity: entrada,
        transform: [{ translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [tamano * 0.7, 0] }) }],
      }}
    >
      <Text style={[styles.titulo, letra(tamano)]}>{palabra}</Text>
    </Animated.View>
  );
}

const CICLO = 10_000;
const TURNO = CICLO / FINALES.length;

// El final del título se turna, letra por letra. Con movimiento reducido
// queda fijo en "en tu mesa".
function FinalQueRota({ tamano, quieto }: { tamano: number; quieto: boolean }) {
  const reloj = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (quieto) return;
    const animacion = Animated.loop(
      Animated.timing(reloj, { toValue: CICLO, duration: CICLO, delay: 0, easing: Easing.linear, useNativeDriver: USAR_DRIVER_NATIVO })
    );
    const espera = setTimeout(() => animacion.start(), 700);
    return () => {
      clearTimeout(espera);
      animacion.stop();
    };
  }, [quieto, reloj]);

  const alto = tamano * 1.4;
  if (quieto) {
    return <Text style={[styles.titulo, letra(tamano), { height: alto, color: colors.acento }]}>{FINALES[FINALES.length - 1]}</Text>;
  }
  return (
    <View style={{ height: alto, alignSelf: 'stretch', overflow: 'hidden' }}>
      {FINALES.map((final, turno) => (
        <View key={final} style={styles.final}>
          {[...final].map((l, i) => {
            const empieza = turno * TURNO + i * 30;
            const inputRange = [empieza, empieza + 400, empieza + 2000, empieza + 2350];
            const curva = { inputRange, easing: Easing.bezier(0.2, 0.8, 0.2, 1), extrapolate: 'clamp' as const };
            return (
              <Animated.View
                key={i}
                style={{
                  opacity: reloj.interpolate({ ...curva, outputRange: [0, 1, 1, 0] }),
                  transform: [{ translateY: reloj.interpolate({ ...curva, outputRange: [tamano * 1.2, 0, 0, -tamano * 1.2] }) }],
                }}
              >
                <Text style={[styles.titulo, letra(tamano), { color: colors.acento }]}>{l === ' ' ? '\u00a0' : l}</Text>
              </Animated.View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

interface DibujoAnimadoProps {
  dibujo: Dibujo;
  orden: number;
  pantalla: number;
  grande: boolean;
  quieto: boolean;
}

// Un salto dura 0,95 s dentro de una vuelta de 10: cada uno salta en su
// momento y después saltan todos juntos.
const SALTO = [0, 0.015, 0.045, 0.075, 0.095];

// Cae al entrar y después flota despacio.
function DibujoAnimado({ dibujo, orden, pantalla, grande, quieto }: DibujoAnimadoProps) {
  const caida = useRef(new Animated.Value(0)).current;
  const flote = useRef(new Animated.Value(0)).current;
  const vuelta = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (quieto) {
      caida.setValue(1);
      flote.setValue(0.5);
      vuelta.setValue(0.2);
      return;
    }
    const entrada = Animated.timing(caida, {
      toValue: 1,
      duration: 1000,
      delay: 150 + (orden === 3 ? 5 : orden) * 140,
      easing: Easing.bezier(0.3, 1.35, 0.5, 1),
      useNativeDriver: USAR_DRIVER_NATIVO,
    });
    const suave = { duration: 3600, easing: Easing.inOut(Easing.sin), useNativeDriver: USAR_DRIVER_NATIVO };
    const vaiven = Animated.loop(
      Animated.sequence([Animated.timing(flote, { toValue: 1, ...suave }), Animated.timing(flote, { toValue: 0, ...suave })])
    );
    const saltos = Animated.loop(
      Animated.timing(vuelta, { toValue: 1, duration: CICLO, easing: Easing.linear, useNativeDriver: USAR_DRIVER_NATIVO })
    );
    const espera = setTimeout(() => saltos.start(), 1500);
    entrada.start();
    vaiven.start();
    return () => {
      clearTimeout(espera);
      entrada.stop();
      vaiven.stop();
      saltos.stop();
    };
  }, [caida, flote, orden, quieto, vuelta]);

  // La imagen trae un borde alrededor del dibujo que no cuenta para ubicarlo.
  const ancho = grande ? Math.min(pantalla * dibujo.grande.vw, dibujo.grande.maximo) : dibujo.chico.ancho;
  const conBorde = ancho * 1.115;
  const lateral = grande
    ? Math.max(pantalla * dibujo.grande.margen, pantalla / 2 - dibujo.grande.alCentro)
    : pantalla / 2 - dibujo.chico.alCentro;

  const propio = (orden % 3) * 0.25;
  const inputRange = [...SALTO.map((t) => propio + t), ...SALTO.map((t) => 0.75 + t)];
  const salto = (v: number[]) => vuelta.interpolate({ inputRange, outputRange: [...v, ...v], extrapolate: 'clamp' });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.dibujo,
        grande ? dibujo.grande.alto : dibujo.chico.alto,
        { [dibujo.lado]: lateral - (conBorde - ancho) / 2, width: conBorde, height: conBorde / dibujo.proporcion },
        {
          opacity: caida.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [
            { translateY: caida.interpolate({ inputRange: [0, 1], outputRange: [-420, 0] }) },
            { rotate: caida.interpolate({ inputRange: [0, 1], outputRange: ['-40deg', '0deg'] }) },
            { translateY: salto([0, 0, -34, 0, 0]) },
            {
              rotate: vuelta.interpolate({
                inputRange,
                outputRange: [0, 0, -9, 0, 0, 0, 0, -9, 0, 0].map((g) => `${g}deg`),
                extrapolate: 'clamp',
              }),
            },
            { scaleX: salto([1, 1.08, 0.98, 1.06, 1]) },
            { scaleY: salto([1, 0.9, 1.04, 0.93, 1]) },
            { translateY: flote.interpolate({ inputRange: [0, 1], outputRange: [-5, 6] }) },
            { rotate: flote.interpolate({ inputRange: [0, 1], outputRange: ['-2.5deg', '2.5deg'] }) },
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
      <Image source={TRAMA} resizeMode="repeat" style={styles.tramaImagen} accessible={false} />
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
  // La imagen está al doble de tamaño para que se vea nítida.
  tramaImagen: { width: '200%', height: '200%', transformOrigin: 'top left', transform: [{ scale: 0.5 }] },
  dibujo: { position: 'absolute' },
  dibujoImagen: { width: '100%', height: '100%' },
  contenido: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  contenidoGrande: { paddingVertical: 112 },
  contenidoChico: { paddingTop: 200, paddingBottom: 180 },
  titulos: { alignItems: 'center', alignSelf: 'stretch' },
  linea: { flexDirection: 'row', justifyContent: 'center' },
  final: { ...StyleSheet.absoluteFill, flexDirection: 'row', justifyContent: 'center', paddingTop: 2 },
  titulo: { color: '#ffffff', fontWeight: '700', textAlign: 'center' },
  subtitulo: { color: '#e4e4e7', fontSize: 17, lineHeight: 27, textAlign: 'center', maxWidth: 480 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 6 },
});
