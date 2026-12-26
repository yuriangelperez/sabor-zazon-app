// En EAS el archivo llega por el secret GOOGLE_SERVICES_JSON (tipo file);
// en local se usa el google-services.json que está ignorado por git.
//
// RUTA_PANEL la define scripts/construir-web.mjs: en saborysazon.xyz el panel
// comparte dominio con la página y vive en /panel. Sin ella no cambia nada.
module.exports = ({ config }) => ({
  ...config,
  ...(process.env.RUTA_PANEL
    ? { experiments: { ...config.experiments, baseUrl: process.env.RUTA_PANEL } }
    : {}),
  android: {
    ...config.android,
    googleServicesFile:
      process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
