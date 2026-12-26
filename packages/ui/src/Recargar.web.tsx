/// <reference lib="dom" />
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { recargarDatos } from './datosRecargables';
import { colors } from './theme';

const RECORRIDO = 64; // cuánto tiene que bajar la flecha para recargar
const RESISTENCIA = 0.45;
const TAMANO = 42;

// En la web, `RefreshControl` de React Native no hace nada y el navegador solo
// recarga si se desplaza la página entera, no una lista. React Native Web le
// pasa la lista como `children` y su estilo.
export function Recargar({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const caja = useRef<View>(null);
  const [baja, setBaja] = useState(0);
  const [recargando, setRecargando] = useState(false);
  const ocupado = useRef(false);

  useEffect(() => {
    const nodo = caja.current as unknown as HTMLElement | null;
    if (!nodo) return;
    let inicio: { x: number; y: number } | null = null;
    let tirando = false;
    let recorrido = 0;
    let montado = true;

    // Solo desde arriba de todo: si algo está desplazado, el gesto es para volver.
    const arribaDeTodo = (desde: EventTarget | null) => {
      for (let n = desde as HTMLElement | null; n && n !== nodo; n = n.parentElement) if (n.scrollTop > 0) return false;
      return true;
    };
    const soltar = () => {
      inicio = null;
      tirando = false;
      recorrido = 0;
      setBaja(0);
    };
    const alTocar = (e: TouchEvent) => {
      if (ocupado.current || e.touches.length !== 1 || !arribaDeTodo(e.target)) return;
      inicio = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const alMover = (e: TouchEvent) => {
      if (!inicio) return;
      if (e.touches.length !== 1) return soltar();
      const x = e.touches[0].clientX - inicio.x;
      const y = e.touches[0].clientY - inicio.y;
      if (!tirando) {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
        // De costado o hacia arriba no es para recargar.
        if (y <= Math.abs(x) || !arribaDeTodo(e.target)) {
          inicio = null;
          return;
        }
        tirando = true;
      }
      if (e.cancelable) e.preventDefault();
      recorrido = Math.min(RECORRIDO * 1.4, Math.max(0, y * RESISTENCIA));
      setBaja(recorrido);
    };
    const alSoltar = () => {
      const recargar = tirando && recorrido >= RECORRIDO;
      soltar();
      if (!recargar) return;
      ocupado.current = true;
      setRecargando(true);
      void recargarDatos().finally(() => {
        ocupado.current = false;
        if (montado) setRecargando(false);
      });
    };

    nodo.addEventListener('touchstart', alTocar, { passive: true });
    nodo.addEventListener('touchmove', alMover, { passive: false });
    nodo.addEventListener('touchend', alSoltar);
    nodo.addEventListener('touchcancel', soltar);
    return () => {
      montado = false;
      nodo.removeEventListener('touchstart', alTocar);
      nodo.removeEventListener('touchmove', alMover);
      nodo.removeEventListener('touchend', alSoltar);
      nodo.removeEventListener('touchcancel', soltar);
    };
  }, []);

  const avance = Math.min(1, baja / RECORRIDO);
  return (
    <View ref={caja} style={[style, styles.caja]}>
      {children}
      {recargando || baja > 0 ? (
        <View
          pointerEvents="none"
          role="status"
          aria-label={recargando ? 'Actualizando' : undefined}
          style={[
            styles.circulo,
            recargando ? { top: 12 } : { top: baja - TAMANO, opacity: 0.4 + avance * 0.6, transform: [{ rotate: `${avance * 270}deg` }] },
          ]}
        >
          {recargando ? (
            <ActivityIndicator size="small" color={colors.acento} />
          ) : (
            <Ionicons name="refresh" size={22} color={avance === 1 ? colors.acento : colors.textSecondary} />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { overflow: 'hidden' },
  circulo: {
    position: 'absolute',
    left: '50%',
    marginLeft: -TAMANO / 2,
    width: TAMANO,
    height: TAMANO,
    borderRadius: TAMANO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceAlt,
  },
});
