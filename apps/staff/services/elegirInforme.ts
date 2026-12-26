/** Abre el selector de archivos y devuelve el texto; null si no se eligió nada. */
export async function elegirInforme(): Promise<string | null> {
  // La app instalada con el APK no trae selector de archivos.
  throw new Error('Para cargar el informe abrí panel.saborysazon.xyz en el navegador de la compu o del celular.');
}
