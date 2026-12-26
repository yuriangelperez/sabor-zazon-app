/** Abre el selector de archivos y devuelve el texto; null si no se eligió nada. */
export function elegirInforme(): Promise<string | null> {
  return new Promise((resolver, rechazar) => {
    const input = document.createElement('input');
    input.type = 'file';
    // Sin `accept`: en Android los CSV de Descargas a veces quedan en gris.
    input.addEventListener('cancel', () => resolver(null));
    input.addEventListener('change', () => {
      const archivo = input.files?.[0];
      if (!archivo) return resolver(null);
      if (archivo.size > 5_000_000) return rechazar(new Error('El archivo es demasiado grande para ser el informe.'));
      archivo.text().then(resolver, rechazar);
    });
    input.click();
  });
}
