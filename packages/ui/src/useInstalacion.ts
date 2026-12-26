/// <reference lib="dom" />
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Lo que entregan Chrome, Edge y Samsung Internet para instalar una página.
interface AvisoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    saborInstalar?: AvisoInstalar; // lo guarda public/index.html
  }
}

export type Equipo = 'android' | 'iphone' | 'compu';

const enWeb = Platform.OS === 'web' && typeof window !== 'undefined';

// ¿Se abrió desde el ícono (y no desde el navegador)?
function estaAbiertaComoApp(): boolean {
  if (!enWeb) return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectarEquipo(): Equipo {
  if (!enWeb) return 'android';
  const ua = navigator.userAgent;
  // El iPad se presenta como Mac, pero tiene pantalla táctil.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone';
  return /Android/.test(ua) ? 'android' : 'compu';
}

export function useInstalacion() {
  const [abiertaComoApp] = useState(estaAbiertaComoApp);
  const [instalada, setInstalada] = useState(abiertaComoApp);
  const [lista, setLista] = useState(() => enWeb && window.saborInstalar != null);

  useEffect(() => {
    if (!enWeb) return;
    const alOfrecer = () => setLista(true);
    const alInstalar = () => {
      window.saborInstalar = undefined;
      setLista(false);
      setInstalada(true);
    };
    window.addEventListener('sabor-instalar', alOfrecer);
    window.addEventListener('appinstalled', alInstalar);
    return () => {
      window.removeEventListener('sabor-instalar', alOfrecer);
      window.removeEventListener('appinstalled', alInstalar);
    };
  }, []);

  // El navegador deja usar cada ofrecimiento una sola vez.
  const instalar = useCallback(async () => {
    const aviso = enWeb ? window.saborInstalar : undefined;
    if (!aviso) return;
    window.saborInstalar = undefined;
    setLista(false);
    await aviso.prompt();
  }, []);

  return { abiertaComoApp, instalada, equipo: detectarEquipo(), puedeInstalar: lista, instalar };
}
