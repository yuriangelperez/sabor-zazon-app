import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// true si la persona pidió menos animaciones en su dispositivo.
export function useMovimientoReducido() {
  const [reducido, setReducido] = useState(false);

  useEffect(() => {
    let vigente = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((valor) => {
      if (vigente) setReducido(valor);
    });
    const suscripcion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducido);
    return () => {
      vigente = false;
      suscripcion.remove();
    };
  }, []);

  return reducido;
}
