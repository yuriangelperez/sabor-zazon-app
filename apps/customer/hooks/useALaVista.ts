/// <reference lib="dom" />
import { useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';

// Avisa la primera vez que el componente aparece en la pantalla, para
// empezar su animación recién ahí. Donde no se puede saber, arranca de una.
export function useALaVista() {
  const ref = useRef<View>(null);
  const [aLaVista, setALaVista] = useState(false);

  useEffect(() => {
    if (aLaVista) return;
    if (typeof IntersectionObserver === 'undefined' || !ref.current) {
      setALaVista(true);
      return;
    }
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) setALaVista(true);
      },
      { threshold: 0.35 }
    );
    observador.observe(ref.current as unknown as Element);
    return () => observador.disconnect();
  }, [aLaVista]);

  return { ref, aLaVista };
}
