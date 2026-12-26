/// <reference lib="dom" />
import { Platform } from 'react-native';

// Solo en la web publicada: en desarrollo guardaría versiones viejas.
export function registrarServiceWorker() {
  if (Platform.OS !== 'web' || __DEV__ || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Sin service worker la página funciona igual; solo no se puede instalar.
  });
}
