// Arma en dist/ un solo sitio. En saborysazon.xyz se ve la página y en
// panel.saborysazon.xyz el panel (vercel.json lleva cada dirección a su lugar):
//   /        la página de pedidos (apps/customer)
//   /panel   el panel del local (apps/staff)
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
