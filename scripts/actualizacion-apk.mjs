// Publica en el sitio la actualización de la APK del panel. La app la busca al
// abrirse, la baja sola y la usa la próxima vez que arranca (protocolo de
// expo-updates: https://docs.expo.dev/technical-specs/expo-updates-1/).
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const TIPOS = { ttf: 'font/ttf', otf: 'font/otf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', json: 'application/json' };

/**
 * @param destino carpeta del sitio donde queda, la misma de `updates.url`
 * @param correr (argumentos de expo, variables) => salida, en apps/staff
 */
export function publicarActualizacion(destino, correr) {
  const variables = { APK_LOCAL: '1' };
  const config = JSON.parse(correr(['config', '--type', 'public', '--json'], variables, true));
  const { runtimeVersion } = config.android;
  const base = new URL('.', config.updates.url).href;
  const armado = mkdtempSync(join(tmpdir(), 'actualizacion-'));
  correr(['export', '--platform', 'android', '--clear', '--output-dir', armado], variables);

  const archivo = (ruta, contentType, extension, clave) => ({
    hash: createHash('sha256').update(readFileSync(join(armado, ruta))).digest('base64url'),
    key: clave,
    contentType,
    ...(extension ? { fileExtension: `.${extension}` } : {}),
    url: base + ruta,
  });
  const { bundle, assets } = JSON.parse(readFileSync(join(armado, 'metadata.json'), 'utf8')).fileMetadata.android;
  const rutaCodigo = bundle.replaceAll('\\', '/');
  const manifiesto = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    runtimeVersion,
    launchAsset: archivo(rutaCodigo, 'application/javascript', null, createHash('md5').update(readFileSync(join(armado, rutaCodigo))).digest('hex')),
    // La clave de cada archivo es la misma que trae la APK: lo que no cambió no se baja de nuevo.
    assets: assets.map(({ path, ext }) => {
      const ruta = path.replaceAll('\\', '/');
      return archivo(ruta, TIPOS[ext] ?? 'application/octet-stream', ext, basename(ruta));
    }),
    metadata: {},
    extra: { expoClient: config, eas: config.extra.eas },
  };
  cpSync(join(armado, '_expo'), join(destino, '_expo'), { recursive: true });
  cpSync(join(armado, 'assets'), join(destino, 'assets'), { recursive: true });
  writeFileSync(join(destino, basename(new URL(config.updates.url).pathname)), JSON.stringify(manifiesto));
  rmSync(armado, { recursive: true, force: true });
  console.log(`Actualización de la APK: ${runtimeVersion}`);
}
