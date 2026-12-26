/// <reference lib="dom" />
import { Platform } from 'react-native';
import { getClaveAvisos, guardarSuscripcion, quitarSuscripcion, verSuscripcion, type SuscripcionPush } from '@sabor/api-client';

/** sin_soporte: este equipo no puede; bloqueados: los rechazó en el navegador. */
export type EstadoAvisos = 'sin_soporte' | 'bloqueados' | 'apagados' | 'prendidos';

const hayAvisos = () =>
  Platform.OS === 'web' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function suscripcionActual(): Promise<PushSubscription | null> {
  const registro = await navigator.serviceWorker.getRegistration('/');
  return (await registro?.pushManager.getSubscription()) ?? null;
}

function datos(s: PushSubscription): SuscripcionPush {
  const { keys } = s.toJSON();
  return { endpoint: s.endpoint, p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' };
}

// Lo último que eligió en este equipo: con promociones, sin ellas o nada.
const ELECCION = 'sabor-avisos';
type Eleccion = 'todos' | 'pedido' | 'apagados';

function recordar(eleccion: Eleccion) {
  try {
    localStorage.setItem(ELECCION, eleccion);
  } catch {
    // Sin lugar para guardar: solo se pierde el recuerdo.
  }
}

function recordada(): Eleccion | null {
  try {
    return localStorage.getItem(ELECCION) as Eleccion | null;
  } catch {
    return null;
  }
}

export const losApago = () => recordada() === 'apagados';

let renovando: Promise<void> | null = null;

// Al reinstalar la app, el celular descarta la suscripción pero conserva el
// permiso: se vuelve a suscribir solo, salvo que la persona los haya apagado.
export function renovarAvisos(): Promise<void> {
  renovando ??= renovar().finally(() => {
    renovando = null;
  });
  return renovando;
}

async function renovar(): Promise<void> {
  if (!hayAvisos() || Notification.permission !== 'granted' || losApago()) return;
  const actual = await suscripcionActual();
  if (actual && (await verSuscripcion(actual.endpoint)) !== null) return;
  // El servidor ya la dio de baja: hace falta una nueva.
  await actual?.unsubscribe();
  await suscribir(recordada() !== 'pedido');
}

export async function leerAvisos(): Promise<{ estado: EstadoAvisos; promociones: boolean }> {
  if (!hayAvisos()) return { estado: 'sin_soporte', promociones: false };
  if (Notification.permission === 'denied') return { estado: 'bloqueados', promociones: false };
  await renovarAvisos().catch(() => {}); // si falla, queda el botón para activarlos
  const actual = await suscripcionActual();
  const promociones = actual ? await verSuscripcion(actual.endpoint) : null;
  return { estado: promociones === null ? 'apagados' : 'prendidos', promociones: promociones === true };
}

// Hay que llamarla al tocar un botón: si no, el iPhone no muestra el permiso.
export async function prenderAvisos(promociones: boolean): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('No diste permiso para los avisos. Podés cambiarlo en los ajustes del celular.');
  }
  await suscribir(promociones);
  recordar(promociones ? 'todos' : 'pedido');
}

async function suscribir(promociones: boolean): Promise<void> {
  const registro = await navigator.serviceWorker.ready;
  const clave = aBytes(await getClaveAvisos());
  let suscripcion = await registro.pushManager.getSubscription();
  // Una suscripción hecha con otra clave ya no sirve.
  if (suscripcion && !iguales(suscripcion.options.applicationServerKey, clave)) {
    await suscripcion.unsubscribe();
    suscripcion = null;
  }
  suscripcion ??= await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
  await guardarSuscripcion(datos(suscripcion), promociones);
}

// Los apaga la persona: no se vuelven a activar solos.
export async function apagarAvisos(): Promise<void> {
  recordar('apagados');
  await desuscribir();
}

/** Deja de recibirlos en este equipo, sin cambiar lo que eligió. */
export async function desuscribir(): Promise<void> {
  if (!hayAvisos()) return;
  const actual = await suscripcionActual();
  if (!actual) return;
  await quitarSuscripcion(actual.endpoint);
  await actual.unsubscribe();
}

function aBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const texto = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(texto, (c) => c.charCodeAt(0));
}

function iguales(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  return new Uint8Array(a).every((v, i) => v === b[i]);
}
