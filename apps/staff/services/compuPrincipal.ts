import { useEffect } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAlRecargar } from '@sabor/ui';
import type { CompuPrincipal } from '@sabor/types';
import { elegirCompuPrincipal, getCompuPrincipal, latir, mensajeError, quitarCompuPrincipal } from '@sabor/api-client';
import { create } from 'zustand';

// El local solo recibe pedidos con la compu principal prendida y recepción
// abierta: esta avisa cada 30 segundos y la base cierra el local si pasan 2
// minutos sin aviso (supabase/migrations/0007_compu_principal.sql).

const CLAVE = 'sabor-compu-principal';
const CADA_MS = 30_000;

// Solo el navegador puede ser la compu principal; el celular no.
export const PUEDE_SER_PRINCIPAL = Platform.OS === 'web';

// Id guardado en este navegador mientras sea la compu principal.
const usePrincipalStore = create<{ dispositivo: string | null }>()(() => ({ dispositivo: null }));

async function guardarDispositivo(dispositivo: string | null) {
  if (dispositivo) await AsyncStorage.setItem(CLAVE, dispositivo);
  else await AsyncStorage.removeItem(CLAVE);
  usePrincipalStore.setState({ dispositivo });
}

// La pestaña del navegador y el panel instalado comparten lo guardado: si la
// compu se elige en una ventana, las demás también tienen que avisar, así el
// local sigue abierto mientras quede alguna.
async function leerDispositivo() {
  const guardado = await AsyncStorage.getItem(CLAVE);
  if (guardado !== usePrincipalStore.getState().dispositivo) usePrincipalStore.setState({ dispositivo: guardado });
}

// Si mientras tanto otra ventana guardó uno nuevo, ese queda.
async function olvidarDispositivo(viejo: string) {
  if ((await AsyncStorage.getItem(CLAVE)) === viejo) await guardarDispositivo(null);
  else await leerDispositivo();
}

// El tsconfig de la app no incluye los tipos del navegador.
interface WorkerWeb {
  onmessage: (() => void) | null;
  terminate: () => void;
}
const webGlobal = globalThis as unknown as {
  Worker?: new (url: string) => WorkerWeb;
  Blob?: new (partes: string[], opciones: { type: string }) => object;
  URL?: { createObjectURL: (blob: object) => string; revokeObjectURL: (url: string) => void };
  crypto?: { getRandomValues: (a: Uint8Array) => Uint8Array };
  navigator?: { userAgent?: string };
  addEventListener?: (evento: 'storage', accion: (e: { key: string | null }) => void) => void;
  removeEventListener?: (evento: 'storage', accion: (e: { key: string | null }) => void) => void;
};

// Los navegadores frenan los timers de una pestaña en segundo plano; los de un
// worker no, y recepción suele quedar atrás de otra ventana.
function repetir(accion: () => void): () => void {
  try {
    const { Worker: W, Blob: B, URL: U } = webGlobal;
    if (W && B && U) {
      const url = U.createObjectURL(new B([`setInterval(() => postMessage(0), ${CADA_MS})`], { type: 'text/javascript' }));
      const worker = new W(url);
      worker.onmessage = accion;
      return () => {
        worker.terminate();
        U.revokeObjectURL(url);
      };
    }
  } catch {
    // Sin workers: queda el timer común.
  }
  const intervalo = setInterval(accion, CADA_MS);
  return () => clearInterval(intervalo);
}

function idNuevo(): string {
  const bytes = webGlobal.crypto?.getRandomValues(new Uint8Array(16));
  if (!bytes) throw new Error('Este navegador no puede ser la compu principal.');
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function nombreCompu(): string {
  const ua = webGlobal.navigator?.userAgent ?? '';
  const sistema = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const navegador = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [sistema, navegador].filter(Boolean).join(' · ') || 'Compu';
}

// Va en el layout del panel: late mientras haya sesión y la pestaña abierta, y
// mantiene al día el estado de la compu elegida.
export function useLatidoCompuPrincipal() {
  const dispositivo = usePrincipalStore((s) => s.dispositivo);
  useAlRecargar(() => useCompuPrincipalStore.getState().cargar());

  useEffect(() => {
    if (!PUEDE_SER_PRINCIPAL) return;
    void leerDispositivo().catch(() => {});
    // Avisa cuando lo cambia otra ventana.
    const alCambiar = (e: { key: string | null }) => {
      if (e.key === CLAVE || e.key === null) void leerDispositivo().catch(() => {});
    };
    webGlobal.addEventListener?.('storage', alCambiar);
    return () => webGlobal.removeEventListener?.('storage', alCambiar);
  }, []);

  useEffect(() => {
    const { cargar } = useCompuPrincipalStore.getState();
    void cargar();
    const intervalo = setInterval(() => void cargar(), CADA_MS);
    return () => clearInterval(intervalo);
  }, [dispositivo]);

  useEffect(() => {
    if (!dispositivo) return;
    let activo = true;
    const avisar = () => {
      latir(dispositivo)
        .then((sigueSiendo) => {
          // Se eligió otra compu (o ninguna): esta deja de avisar.
          if (activo && !sigueSiendo) void olvidarDispositivo(dispositivo);
        })
        .catch(() => {
          // Sin internet: se reintenta en el próximo aviso.
        });
    };
    avisar();
    const parar = repetir(avisar);
    return () => {
      activo = false;
      parar();
    };
  }, [dispositivo]);
}

interface EstadoCompuPrincipal {
  compu: CompuPrincipal | null;
  cargando: boolean;
  error: string | null;
  cargar: () => Promise<void>;
  elegirEsta: () => Promise<void>;
  quitar: () => Promise<void>;
}

let consulta = 0;

// La compu elegida y si está prendida. Lo consulta el layout; lo muestran
// Ajustes y el encabezado.
export const useCompuPrincipalStore = create<EstadoCompuPrincipal>()((set, get) => {
  const ejecutar = async (accion: () => Promise<void>) => {
    try {
      await accion();
      await get().cargar();
    } catch (err) {
      set({ error: mensajeError(err) });
    }
  };
  return {
    compu: null,
    cargando: true,
    error: null,
    // Primero lee el id guardado: si preguntara sin él, esta compu figuraría como
    // otra. Y si se superponen dos consultas, vale solo la última.
    cargar: async () => {
      const esta = ++consulta;
      const vigente = () => esta === consulta;
      try {
        if (PUEDE_SER_PRINCIPAL) await leerDispositivo();
        const compu = await getCompuPrincipal(usePrincipalStore.getState().dispositivo);
        if (vigente()) set({ compu, error: null });
      } catch (err) {
        if (vigente()) set({ error: mensajeError(err) });
      } finally {
        if (vigente()) set({ cargando: false });
      }
    },
    elegirEsta: () =>
      ejecutar(async () => {
        const id = idNuevo();
        await elegirCompuPrincipal(id, nombreCompu());
        await guardarDispositivo(id);
      }),
    quitar: () =>
      ejecutar(async () => {
        await quitarCompuPrincipal();
        await guardarDispositivo(null);
      }),
  };
});

export function useCompuApagada(): boolean {
  return useCompuPrincipalStore((s) => s.compu != null && !s.compu.conectada);
}
