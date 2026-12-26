// Arma en dist/ un solo sitio para saborysazon.xyz:
//   /        la página de pedidos (apps/customer)
//   /panel   el panel del local (apps/staff)
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const salida = join(raiz, 'dist');
const RUTA_PANEL = '/panel';

function exportar(app, destino, variables = {}) {
  // --clear: las dos apps comparten la caché de Metro y las variables quedan
  // escritas en el código; sin esto una podría salir con las de la otra.
  const { status, signal, error } = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--clear', '--output-dir', destino], {
    cwd: join(raiz, 'apps', app),
    env: { ...process.env, ...variables },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (status !== 0) {
    // Con status null el proceso no terminó solo: por ejemplo, SIGKILL por falta de memoria.
    console.error(`No se pudo armar apps/${app}: código ${status}, señal ${signal}${error ? `, ${error.message}` : ''}`);
    process.exit(status ?? 1);
  }
}

rmSync(salida, { recursive: true, force: true });
exportar('customer', salida, { EXPO_PUBLIC_CLAVE_SESION: 'sabor-sesion-cliente' });
exportar('staff', join(salida, RUTA_PANEL), { RUTA_PANEL, EXPO_PUBLIC_CLAVE_SESION: 'sabor-sesion-panel' });
