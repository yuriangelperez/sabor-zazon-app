// Arma en dist/ un solo sitio. En saborysazon.xyz se ve la página y en
// panel.saborysazon.xyz el panel (vercel.json lleva cada dirección a su lugar):
//   /        la página de pedidos (apps/customer)
//   /panel   el panel del local (apps/staff)
//   /panel/actualizacion   la última versión para la APK del panel
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { publicarActualizacion } from './actualizacion-apk.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const salida = join(raiz, 'dist');
const RUTA_PANEL = '/panel';

function expo(app, argumentos, variables = {}, leer = false) {
  const { status, signal, error, stdout } = spawnSync('npx', ['expo', ...argumentos], {
    cwd: join(raiz, 'apps', app),
    env: { ...process.env, ...variables },
    stdio: leer ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (status !== 0) {
    // Con status null el proceso no terminó solo: por ejemplo, SIGKILL por falta de memoria.
    console.error(`No se pudo armar apps/${app}: código ${status}, señal ${signal}${error ? `, ${error.message}` : ''}`);
    process.exit(status ?? 1);
  }
  return stdout;
}

function exportar(app, destino, variables = {}) {
  // --clear: las dos apps comparten la caché de Metro y las variables quedan
  // escritas en el código; sin esto una podría salir con las de la otra.
  expo(app, ['export', '--platform', 'web', '--clear', '--output-dir', destino], variables);
}

rmSync(salida, { recursive: true, force: true });
exportar('customer', salida, { EXPO_PUBLIC_CLAVE_SESION: 'sabor-sesion-cliente' });
exportar('staff', join(salida, RUTA_PANEL), { RUTA_PANEL, EXPO_PUBLIC_CLAVE_SESION: 'sabor-sesion-panel' });
publicarActualizacion(join(salida, RUTA_PANEL, 'actualizacion'), (argumentos, variables, leer) => expo('staff', argumentos, variables, leer));

// /empanadas se manda por WhatsApp: lleva su propia vista previa (título e
// imagen con los dibujos). La página es la misma de siempre.
const portada = readFileSync(join(salida, 'index.html'), 'utf8');
const vistaPrevia = `<meta property="og:title" content="¿Cómo identificar tus empanadas?" />
    <meta property="og:description" content="Mirá los puntos marcados en la masa." />
    <meta property="og:image" content="https://saborysazon.xyz/iconos/guia-empanadas.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
  </head>`;
if (!portada.includes('</head>')) throw new Error('No se encontró </head> en el index.html exportado.');
mkdirSync(join(salida, 'empanadas'), { recursive: true });
writeFileSync(join(salida, 'empanadas', 'index.html'), portada.replace('</head>', vistaPrevia));
