// Una actualización por internet cambia las pantallas y el código, pero no lo
// que Android trae compilado (cámara, sonido, avisos…). Este código resume esa
// parte: si cambia, la actualización sale con otro nombre y las APK ya
// instaladas no la bajan. Ahí sí hay que armar una APK nueva.
const { createHash } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const raiz = join(__dirname, '..', '..');
const SIEMPRE = ['expo', 'react-native'];

// Paquetes con código de Android que usa el panel, con su versión exacta.
function paquetesNativos() {
  const { packages } = JSON.parse(readFileSync(join(raiz, 'package-lock.json'), 'utf8'));
  const ubicar = (nombre, desde) => {
    for (let base = desde; ; base = base.slice(0, Math.max(0, base.lastIndexOf('/')))) {
      const ruta = `${base ? `${base}/` : ''}node_modules/${nombre}`;
      if (packages[ruta]) return packages[ruta].link ? packages[ruta].resolved : ruta;
      if (!base) return null;
    }
  };
  const vistos = new Set(['apps/staff']);
  for (const ruta of vistos) {
    const { dependencies, peerDependencies } = packages[ruta] ?? {};
    for (const nombre of Object.keys({ ...dependencies, ...peerDependencies })) {
      const destino = ubicar(nombre, ruta);
      if (destino) vistos.add(destino);
    }
  }
  return [...vistos]
    .filter((ruta) => ruta.includes('node_modules/'))
    .map((ruta) => ({ ruta, nombre: ruta.split('node_modules/').pop(), version: packages[ruta].version }))
    .filter(({ ruta, nombre }) => SIEMPRE.includes(nombre) || existsSync(join(raiz, ruta, 'android')))
    .map(({ nombre, version }) => `${nombre}@${version}`)
    .sort();
}

module.exports = function versionNativa(config) {
  const { package: paquete, permissions, blockedPermissions, adaptiveIcon } = config.android;
  const partes = [paquetesNativos(), config.plugins, config.scheme, config.orientation, paquete, permissions, blockedPermissions, adaptiveIcon];
  return `${config.version}-${createHash('sha256').update(JSON.stringify(partes)).digest('hex').slice(0, 10)}`;
};
