// Arma la APK del panel (apps/staff) sin EAS, en esta computadora.
// Necesita Java 17 y ANDROID_HOME con el SDK y el NDK de Android.
//
//   EXPO_PUBLIC_SUPABASE_URL=… EXPO_PUBLIC_SUPABASE_ANON_KEY=… \\
//   FIRMA=/ruta/panel.jks FIRMA_CLAVE=… node scripts/construir-apk.mjs salida.apk
//
// Hay que usar siempre la misma firma: con otra, Android no deja actualizar la
// app instalada. VERSION_APK (un número que crece) identifica cada versión.
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'staff');
const android = join(app, 'android');
const { FIRMA, FIRMA_CLAVE, VERSION_APK = '1' } = process.env;
const salida = process.argv[2];

for (const nombre of ['ANDROID_HOME', 'EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY', 'FIRMA', 'FIRMA_CLAVE']) {
  if (!process.env[nombre]) throw new Error(`Falta la variable ${nombre}.`);
}
if (!salida) throw new Error('Falta la ruta de la APK de salida.');
if (!/^[1-9]\d*$/.test(VERSION_APK)) throw new Error('VERSION_APK tiene que ser un número entero.');

function correr(comando, argumentos, cwd) {
  const { status, signal, error } = spawnSync(comando, argumentos, {
    cwd,
    env: { ...process.env, APK_LOCAL: '1', NODE_ENV: 'production' },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (status !== 0) {
    console.error(`Falló ${comando}: código ${status}, señal ${signal}${error ? `, ${error.message}` : ''}`);
    process.exit(status ?? 1);
  }
}

// prebuild cambia los comandos de package.json: se deja como estaba.
const paquete = join(app, 'package.json');
const paqueteOriginal = readFileSync(paquete);
correr('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], app);
writeFileSync(paquete, paqueteOriginal);

const gradle = join(android, 'app', 'build.gradle');
const original = readFileSync(gradle, 'utf8');
if (!/versionCode \d+/.test(original)) throw new Error('No se encontró versionCode en build.gradle.');
// Comprimida pesa la mitad: se descarga desde Ajustes, muchas veces con datos del celular.
const COMPRIMIR = `
android { packagingOptions { jniLibs { useLegacyPackaging true }; dex { useLegacyPackaging true } } }
`;
writeFileSync(gradle, original.replace(/versionCode \d+/, `versionCode ${VERSION_APK}`) + COMPRIMIR);

correr(
  join(android, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew'),
  [
    'assembleRelease',
    '--no-daemon',
    // Con la memoria que trae el proyecto por defecto no alcanza.
    '-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1536m',
    // Los celulares: sin esto suma las versiones para emuladores.
    '-PreactNativeArchitectures=armeabi-v7a,arm64-v8a',
    `-Pandroid.injected.signing.store.file=${resolve(FIRMA)}`,
    `-Pandroid.injected.signing.store.password=${FIRMA_CLAVE}`,
    '-Pandroid.injected.signing.key.alias=panel',
    `-Pandroid.injected.signing.key.password=${FIRMA_CLAVE}`,
  ],
  android
);
copyFileSync(join(android, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'), salida);
console.log(`APK lista: ${salida}`);
