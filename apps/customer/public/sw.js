// Service worker de la página: permite instalarla y que abra aunque falle la
// conexión. El menú, los precios y los pedidos siempre se piden a la red.
const CACHE = 'sabor-v1';
const INICIO = '/';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(INICIO)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  // El panel del local (en las vistas previas comparte dirección): no se toca.
  if (request.method !== 'GET' || url.origin !== self.location.origin || /^\/panel(\/|$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    e.respondWith(conRespaldo(request));
  } else if (/^\/(_expo\/static|assets|iconos)\//.test(url.pathname)) {
    e.respondWith(primeroCache(request, url));
  }
});

// Las páginas son todas el mismo index.html: se guarda la última que cargó.
async function conRespaldo(request) {
  const cache = await caches.open(CACHE);
  try {
    const respuesta = await fetch(request);
    if (respuesta.ok) await cache.put(INICIO, respuesta.clone());
    return respuesta;
  } catch (error) {
    const guardada = await cache.match(INICIO);
    if (guardada) return guardada;
    throw error;
  }
}

// Los archivos llevan un código en el nombre: si cambian, cambia el nombre.
async function primeroCache(request, url) {
  const cache = await caches.open(CACHE);
  const guardada = await cache.match(request);
  if (guardada) return guardada;
  const respuesta = await fetch(request);
  // Un archivo que ya no existe vuelve como la página de inicio: no se guarda.
  if (respuesta.ok && !(respuesta.headers.get('content-type') || '').includes('text/html')) {
    if (url.pathname.startsWith('/_expo/static/js/')) await borrarProgramasViejos(cache, url);
    await cache.put(request, respuesta.clone());
  }
  return respuesta;
}

async function borrarProgramasViejos(cache, nueva) {
  const claves = await cache.keys();
  await Promise.all(
    claves
      .filter((k) => /\/_expo\/static\/js\/web\/index-/.test(k.url) && k.url !== nueva.href)
      .map((k) => cache.delete(k))
  );
}

// Avisos del pedido, sellos y promociones (supabase/functions/avisos).
self.addEventListener('push', (e) => {
  const { titulo, texto, enlace, tipo } = e.data ? e.data.json() : {};
  e.waitUntil(
    self.registration.showNotification(titulo || 'Sabor y Sazón', {
      body: texto || '',
      icon: '/iconos/app-192.png',
      badge: '/iconos/aviso.png',
      lang: 'es-AR',
      // El aviso nuevo del mismo pedido reemplaza al anterior y vuelve a sonar.
      tag: enlace && enlace !== '/' ? enlace : tipo,
      renotify: true,
      data: { enlace: enlace || '/' },
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data.enlace, self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (ventanas) => {
      const abierta = ventanas.find((v) => !new URL(v.url).pathname.startsWith('/panel'));
      if (!abierta) return self.clients.openWindow(destino);
      await abierta.focus();
      return abierta.navigate(destino).catch(() => self.clients.openWindow(destino));
    })
  );
});
