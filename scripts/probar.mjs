// Abre en esta compu la página y el panel, para mirar los cambios antes de
// publicarlos: npm run probar
//   http://localhost:8081   la página de pedidos (apps/customer)
//   http://localhost:8082   el panel del local (apps/staff)
// Usa la base de datos REAL: lo que se guarda acá queda guardado de verdad.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const correr = (comando) => spawnSync(comando, { cwd: raiz, shell: true, stdio: 'inherit' }).status === 0;
const leer = (ruta) => (existsSync(ruta) ? readFileSync(ruta, 'utf8') : null);

// Trae lo último de la rama. Sin internet o con cambios propios, sigue con lo que hay.
const candado = join(raiz, 'package-lock.json');
const antes = leer(candado);
if (!correr('git pull --ff-only')) console.warn('\nNo se pudo traer lo último de GitHub: se abre lo que hay en esta compu.\n');
if (!existsSync(join(raiz, 'node_modules')) || leer(candado) !== antes) {
  if (!correr('npm ci')) process.exit(1);
}

for (const app of ['customer', 'staff']) {
  const env = join(raiz, 'apps', app, '.env');
  if (!existsSync(env)) copyFileSync(join(raiz, 'apps/staff/.env.example'), env); // datos públicos
}

console.log(`
  Página:  http://localhost:8081
  Panel:   http://localhost:8082

  Ojo: usa la base real. Un pedido hecho acá entra de verdad.
  Para cerrar, Ctrl + C.
`);

const abiertas = [
  ['customer', 8081],
  ['staff', 8082],
].map(([app, puerto]) =>
  spawn(`npx expo start --web --port ${puerto}`, {
    cwd: join(raiz, 'apps', app),
    shell: true,
    // Sin teclado: los dos Expo se pelearían por la misma terminal.
    stdio: ['ignore', 'inherit', 'inherit'],
  })
);
for (const p of abiertas) p.on('exit', (codigo) => codigo && console.error(`Una de las dos se cerró (código ${codigo}).`));
