// En EAS el archivo llega por el secret GOOGLE_SERVICES_JSON (tipo file);
// en local se usa el google-services.json que está ignorado por git.
//
// RUTA_PANEL la define scripts/construir-web.mjs: en la web el panel
// comparte dominio con la página y vive en /panel. Sin ella no cambia nada.
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const versionNativa = require('./version-nativa');

// Sin el archivo de Firebase la app se arma igual, pero no recibe avisos de
// pedidos con la pantalla apagada o la app cerrada.
const archivoFirebase =
  process.env.GOOGLE_SERVICES_JSON ??
  (existsSync(join(__dirname, 'google-services.json')) ? './google-services.json' : undefined);

module.exports = ({ config }) => ({
  ...config,
  ...(process.env.RUTA_PANEL
    ? { experiments: { ...config.experiments, baseUrl: process.env.RUTA_PANEL } }
    : {}),
  // La APK armada a mano (scripts/construir-apk.mjs) busca las actualizaciones
  // en nuestro sitio; las deja ahí scripts/construir-web.mjs.
  ...(process.env.APK_LOCAL
    ? { updates: { url: `https://panel.saborysazon.xyz/panel/actualizacion/android-${versionNativa(config)}.json` } }
    : {}),
  android: {
    ...config.android,
    googleServicesFile: archivoFirebase,
    ...(process.env.APK_LOCAL ? { runtimeVersion: versionNativa(config) } : {}),
  },
});
