// Google Maps incrustado: muestra la dirección sin necesitar una clave.
export function MapaGoogle({ direccion }: { direccion: string }) {
  return (
    <iframe
      title={`Mapa de ${direccion}`}
      src={`https://maps.google.com/maps?q=${encodeURIComponent(direccion)}&z=16&hl=es-419&output=embed`}
      style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
    />
  );
}
