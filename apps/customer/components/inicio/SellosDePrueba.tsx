import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Text } from '@sabor/ui';

import { USAR_DRIVER_NATIVO } from '../../constants/animacion';
import { useALaVista } from '../../hooks/useALaVista';
import { useMovimientoReducido } from '../../hooks/useMovimientoReducido';

const TOTAL = 8;
const AL_EMPEZAR = 5;
const SELLO = require('../../assets/images/dibujos/sello-arepa.png');
const AREPA = require('../../assets/images/dibujos/arepa.png');

const PAPELES = [
  [187, 21], [147, 91], [71, 135], [-26, 145], [-116, 116], [-175, 54],
  [-187, -21], [-147, -91], [-71, -135], [26, -145], [116, -116], [175, -54],
].map(([x, y], i) => ({ x, y, color: [colors.acento, '#c4573a', colors.textPrimary][i % 3] }));

// Tarjeta de sellos para probar: cada toque suma uno y al octavo aparece el premio.
export function SellosDePrueba() {
  const quieto = useMovimientoReducido();
  const { ref, aLaVista } = useALaVista();
  const [sellos, setSellos] = useState(AL_EMPEZAR);
  const [probado, setProbado] = useState(false);
  const [gano, setGano] = useState(false);
  const completa = sellos === TOTAL;
  const faltan = TOTAL - sellos;
  const texto = completa
    ? 'Tarjeta completa: tenés una arepa de regalo.'
    : `Con ocho compras, una arepa de regalo. ${faltan === 1 ? 'Falta 1.' : `Faltan ${faltan}.`}`;

  // Primero se ve el último sello y recién después el premio.
  useEffect(() => {
    if (!completa) return;
    const espera = setTimeout(() => setGano(true), 2000);
    return () => clearTimeout(espera);
  }, [completa]);

  const sellar = () => {
    setProbado(true);
    setGano(false);
    setSellos(completa ? 0 : sellos + 1);
  };

  return (
    <>
      <View>
        <View style={styles.encabezado}>
          <Ionicons name="ribbon-outline" size={22} color={colors.acento} />
          <Text accessibilityRole="header" style={styles.titulo}>
            Tarjeta de sellos
          </Text>
        </View>
        <Text style={styles.texto} accessibilityLiveRegion="polite">
          {texto}
        </Text>
      </View>

      <View ref={ref}>
        <View style={[styles.grilla, gano && { opacity: 0 }]} accessible accessibilityRole="image" accessibilityLabel={texto}>
          {Array.from({ length: TOTAL }, (_, i) => (
            <View key={i} style={styles.celda}>
              <View style={styles.lugar}>
                {aLaVista && i < sellos ? (
                  <Sello orden={i} demora={probado ? 0 : i * 140} fiesta={completa} quieto={quieto} />
                ) : null}
              </View>
            </View>
          ))}
        </View>
        {gano ? <Premio quieto={quieto} /> : null}
      </View>

      <Button
        label={completa ? 'Empezar de nuevo' : 'Probar cómo se suma un sello'}
        variante="contorno"
        icono={<Ionicons name="add-circle-outline" size={20} color={colors.acento} />}
        onPress={sellar}
        style={styles.boton}
      />
    </>
  );
}

interface SelloProps {
  orden: number;
  demora: number;
  fiesta: boolean;
  quieto: boolean;
}

// Cae como un sello de goma y después saluda cada tanto, en ola. Con la
// tarjeta completa dan una vuelta entera.
function Sello({ orden, demora, fiesta, quieto }: SelloProps) {
  const caida = useRef(new Animated.Value(0)).current;
  const ola = useRef(new Animated.Value(0)).current;
  const vuelta = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (quieto) {
      caida.setValue(1);
      return;
    }
    const animacion = Animated.timing(caida, {
      toValue: 1,
      duration: 500,
      delay: demora,
      easing: Easing.bezier(0.3, 0, 0.2, 1),
      useNativeDriver: USAR_DRIVER_NATIVO,
    });
    animacion.start();
    return () => animacion.stop();
    // La demora es solo la de la primera vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caida, quieto]);

  useEffect(() => {
    if (quieto) return;
    if (fiesta) {
      ola.setValue(0);
      const animacion = Animated.timing(vuelta, {
        toValue: 1,
        duration: 800,
        delay: 500 + orden * 70,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        useNativeDriver: USAR_DRIVER_NATIVO,
      });
      animacion.start();
      return () => animacion.stop();
    }
    vuelta.setValue(0);
    // Todas comparten el mismo reloj, así la ola no se desarma al sumar sellos.
    const ciclo = Animated.loop(
      Animated.sequence([
        Animated.timing(ola, { toValue: 1, duration: 280, easing: Easing.inOut(Easing.quad), useNativeDriver: USAR_DRIVER_NATIVO }),
        Animated.timing(ola, { toValue: 0, duration: 360, easing: Easing.inOut(Easing.quad), useNativeDriver: USAR_DRIVER_NATIVO }),
        Animated.delay(3360),
      ])
    );
    const faltaParaLaOla = 4000 - ((Date.now() - orden * 130) % 4000);
    const espera = setTimeout(() => ciclo.start(), Math.max(700 + demora, faltaParaLaOla));
    return () => {
      clearTimeout(espera);
      ciclo.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiesta, ola, orden, quieto, vuelta]);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: caida.interpolate({ inputRange: [0, 0.65, 1], outputRange: [0, 1, 1] }),
          transform: [
            { scale: caida.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1.9, 0.95, 1] }) },
            { rotate: caida.interpolate({ inputRange: [0, 0.65, 1], outputRange: ['-16deg', '0deg', '0deg'] }) },
            { translateY: ola.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
            { rotate: ola.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-10deg'] }) },
            { scale: vuelta.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.14, 1] }) },
            { rotate: vuelta.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
          ],
        },
      ]}
    >
      <Image source={SELLO} style={styles.imagen} accessible={false} />
    </Animated.View>
  );
}

function Premio({ quieto }: { quieto: boolean }) {
  const { width } = useWindowDimensions();
  const entrada = useRef(new Animated.Value(quieto ? 1 : 0)).current;
  const papel = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (quieto) return;
    const animacion = Animated.parallel([
      Animated.spring(entrada, { toValue: 1, friction: 5, tension: 60, useNativeDriver: USAR_DRIVER_NATIVO }),
      Animated.timing(papel, {
        toValue: 1,
        duration: 1300,
        delay: 180,
        easing: Easing.bezier(0.1, 0.7, 0.3, 1),
        useNativeDriver: USAR_DRIVER_NATIVO,
      }),
    ]);
    animacion.start();
    return () => animacion.stop();
  }, [entrada, papel, quieto]);

  const tamano = Math.min(28, Math.max(20, width * 0.024));
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.premio,
        {
          opacity: entrada,
          transform: [
            { scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
            { rotate: entrada.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] }) },
          ],
        },
      ]}
    >
      <View style={styles.premioDibujo}>
        {quieto
          ? null
          : PAPELES.map((p) => (
              <Animated.View
                key={`${p.x} ${p.y}`}
                style={[
                  styles.papel,
                  {
                    backgroundColor: p.color,
                    opacity: papel.interpolate({ inputRange: [0, 0.02, 0.6, 1], outputRange: [0, 1, 1, 0] }),
                    transform: [
                      { translateX: papel.interpolate({ inputRange: [0, 1], outputRange: [0, p.x] }) },
                      { translateY: papel.interpolate({ inputRange: [0, 1], outputRange: [0, p.y] }) },
                      { rotate: papel.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '300deg'] }) },
                    ],
                  },
                ]}
              />
            ))}
        <Image source={AREPA} style={styles.imagen} resizeMode="contain" accessible={false} />
      </View>
      <Text style={[styles.premioTexto, { fontSize: tamano, lineHeight: tamano * 1.2 }]}>¡Te ganaste una arepa gratis!</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { color: colors.textPrimary, fontSize: 19, lineHeight: 24, fontWeight: '700' },
  texto: { color: colors.textSecondary, fontSize: 15, lineHeight: 24, marginTop: 6 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', margin: -7 },
  celda: { width: '25%', padding: 7 },
  lugar: { width: '100%', aspectRatio: 1, borderRadius: 999, borderWidth: 1, borderColor: '#3f3f46' },
  imagen: { width: '100%', height: '100%' },
  boton: { alignSelf: 'flex-start', marginTop: 'auto' },
  premio: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  premioDibujo: { width: '44%', maxWidth: 215, aspectRatio: 644 / 606 },
  papel: { position: 'absolute', left: '50%', top: '50%', width: 10, height: 10, margin: -5, borderRadius: 3 },
  premioTexto: { flexShrink: 1, maxWidth: 230, color: colors.acento, fontWeight: '700' },
});
