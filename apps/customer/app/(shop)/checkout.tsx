import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { METODOS_MERCADO_PAGO, type CotizacionEnvio, type MetodoEntrega, type MetodoPago, type Punto } from '@sabor/types';
import { cotizarEnvio, crearPedido, mensajeError, ubicarAproximado } from '@sabor/api-client';
import {
  abrirDireccionEnMapa,
  acentoAlpha,
  Button,
  Chip,
  colors,
  consultaCompleta,
  geocodificarEnCelular,
  radii,
  Recargar,
  spacing,
  Text,
  TextInput,
} from '@sabor/ui';
import { evaluarCupon, faltaStock, formatPrice, TITULO_CUPON } from '@sabor/utils';

import { Contenedor } from '../../components/Contenedor';
import { EstadoLocalBanner } from '../../components/EstadoLocalBanner';
import { FaltaStock } from '../../components/FaltaStock';
import { MapaUbicacion } from '../../components/mapa/MapaUbicacion';
import { VistaPreviaDireccion } from '../../components/mapa/VistaPreviaDireccion';
import { LOCAL } from '../../constants/local';
import { TerminosModal } from '../../components/TerminosModal';
import { useLocal } from '../../hooks/useLocal';
import { abrirPagoMercadoPago } from '../../hooks/usePagoMercadoPago';
import { selectSubtotal, useCarritoStore } from '../../stores/useCarritoStore';
import { useCuentaStore } from '../../stores/useCuentaStore';
import { usePedidosStore, type DireccionGuardada } from '../../stores/usePedidosStore';
import { useStockStore } from '../../stores/useStockStore';

const METODOS_PAGO: { id: MetodoPago; titulo: string; detalle: string; conRecargo: boolean; icono: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'billetera_virtual_alias', titulo: 'Transferencia', detalle: 'Alias o CVU', conRecargo: false, icono: 'swap-horizontal-outline' },
  { id: 'efectivo', titulo: 'Efectivo', detalle: 'Al recibir o retirar', conRecargo: false, icono: 'cash-outline' },
  { id: 'billetera_virtual_checkout', titulo: 'Mercado Pago', detalle: 'Dinero en cuenta', conRecargo: true, icono: 'wallet-outline' },
  { id: 'tarjeta', titulo: 'Tarjeta', detalle: 'Débito o crédito', conRecargo: true, icono: 'card-outline' },
];

const PROPINAS = [0, 5, 10, 15];

// RF-06: checkout. Los totales de esta pantalla son una vista previa: el
// total definitivo lo calcula la base de datos al crear el pedido.
export default function Checkout() {
  const insets = useSafeAreaInsets();
  const items = useCarritoStore((s) => s.items);
  const subtotal = useCarritoStore(selectSubtotal);
  const vaciar = useCarritoStore((s) => s.vaciar);
  const datosGuardados = usePedidosStore();
  const { config, abierto } = useLocal();

  const [nombre, setNombre] = useState(datosGuardados.nombre);
  const [celular, setCelular] = useState(datosGuardados.celular);
  const [entrega, setEntrega] = useState<MetodoEntrega>('retiro_local');
  // La dirección se pide en partes (calle, altura y localidad) para que llegue
  // bien escrita: "Adolfo Alsina" sin altura o con indicaciones entre
  // paréntesis no la encuentra ningún mapa. `direccion` es la unión de las tres.
  const [calle, setCalle] = useState('');
  const [altura, setAltura] = useState('');
  const [localidad, setLocalidad] = useState('');
  const [otraLocalidad, setOtraLocalidad] = useState(false);
  const [sinNumero, setSinNumero] = useState(false);
  const [direccion, setDireccion] = useState('');
  const [detalleDireccion, setDetalleDireccion] = useState('');
  const [cotizacion, setCotizacion] = useState<CotizacionEnvio | null>(null);
  const [cotizando, setCotizando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  // Pin que marcó el cliente en el mapa (cuando la dirección escrita no se
  // encuentra o queda mal ubicada). Si después cambia el texto, se descarta y
  // se busca lo nuevo: un pin viejo (ej. "Estoy acá" desde una PC, que ubica
  // por IP) no puede ganarle a una dirección que sí se encuentra.
  const [pinElegido, setPinElegido] = useState<Punto | null>(null);
  // Mapa abierto: dónde arrancó, dónde está el pin ahora y a dónde moverlo
  // (cuando el cliente cambia la dirección con el mapa abierto).
  const [mapa, setMapa] = useState<{ centro: Punto; zoom: number; pin: Punto; irA: Punto | null; aviso: string | null } | null>(
    null
  );
  const direccionAlAbrirMapa = useRef('');
  // Último punto encontrado: la vista previa (OpenStreetMap) lo sigue
  // mostrando mientras busca la dirección nueva, así no parpadea al escribir.
  const [vistaPrevia, setVistaPrevia] = useState<Punto | null>(null);
  // Última dirección (+ pin) pedida o ya cotizada: evita pedirla dos veces
  // cuando el blur del campo y el botón llegan juntos.
  const consultaEnCurso = useRef('');
  const cuenta = useCuentaStore((s) => s.cuenta);
  const [usarCupon, setUsarCupon] = useState(false);
  const [propinaPorcentaje, setPropinaPorcentaje] = useState(0);
  const [pago, setPago] = useState<MetodoPago | null>(null);
  const [observaciones, setObservaciones] = useState('');
  const [verTerminos, setVerTerminos] = useState(false);
  const [intentoEnviar, setIntentoEnviar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stock = useStockStore((s) => s.stock);
  const cargarStock = useStockStore((s) => s.cargar);
  const faltan = faltaStock(items, stock);

  // Recepción puede apagar el delivery: solo se puede retirar en el local.
  const sinDelivery = config != null && !config.deliveryActivo;
  useEffect(() => {
    if (sinDelivery) setEntrega('retiro_local');
  }, [sinDelivery]);

  const cambiarPartes = (cambios: Partial<{ calle: string; altura: string; localidad: string; sinNumero: boolean }>) => {
    const p = { calle, altura, localidad, sinNumero, ...cambios };
    if (cambios.calle !== undefined) setCalle(p.calle);
    if (cambios.altura !== undefined) setAltura(p.altura);
    if (cambios.localidad !== undefined) setLocalidad(p.localidad);
    if (cambios.sinNumero !== undefined) setSinNumero(p.sinNumero);
    cambiarDireccion(unirDireccion(p.calle, p.sinNumero ? '' : p.altura, p.localidad));
  };

  // Dirección de un pedido anterior: se completa sola y calcula el envío.
  const usarGuardada = (d: DireccionGuardada) => {
    setMapa(null);
    setOtraLocalidad(false);
    cambiarPartes({ calle: d.calle, altura: d.altura, localidad: d.localidad, sinNumero: d.sinNumero });
    setDetalleDireccion(d.detalle);
    setPinElegido(d.pin);
    void calcularEnvio(d.pin, unirDireccion(d.calle, d.sinNumero ? '' : d.altura, d.localidad));
  };

  const elegirDelivery = () => {
    setEntrega('delivery');
    if (!direccion && datosGuardados.direcciones[0]) usarGuardada(datosGuardados.direcciones[0]);
  };

  // Si escribió "Adolfo Alsina 3048" en la calle, la altura pasa a su campo.
  const ordenarCalle = () => {
    const m = calle.trim().match(/^(\D{3,}?)\s+(\d{1,5})\b(.*)$/);
    if (m && !altura) {
      cambiarPartes({ calle: limpiarCalle(m[1]), altura: m[2], sinNumero: false });
      if (m[3].trim()) setDetalleDireccion((d) => [d, m[3].replace(/^[\s,.;-]+/, '').trim()].filter(Boolean).join(', '));
    }
  };

  const cambiarDireccion = (valor: string) => {
    setDireccion(valor);
    if (!valor.trim()) setVistaPrevia(null);
    consultaEnCurso.current = '';
    setPinElegido(null);
    setCotizacion(null);
    setErrorEnvio(null);
  };

  // Busca la dirección (o mide desde el pin, si marcó uno) y trae la
  // distancia y el costo.
  const calcularEnvio = async (pin: Punto | null = pinElegido, texto = direccion) => {
    const buscada = texto.trim();
    const consulta = `${buscada}|${pin ? `${pin.lat},${pin.lng}` : ''}`;
    if (!buscada || consultaEnCurso.current === consulta) return;
    consultaEnCurso.current = consulta;
    setCotizando(true);
    setErrorEnvio(null);
    try {
      // En el celular, primero el buscador del teléfono (en Android, Google):
      // encuentra la altura exacta donde OpenStreetMap solo tiene la calle.
      // En web, o si no la encuentra, la busca la función como siempre.
      let punto = pin;
      let deLaDireccion = false;
      if (!pin && Platform.OS !== 'web') {
        const enCelular = await geocodificarEnCelular(consultaCompleta(buscada, LOCAL.contextoGoogle));
        if (enCelular) {
          punto = { lat: enCelular.latitud, lng: enCelular.longitud };
          deLaDireccion = true;
        }
      }
      const nueva = await cotizarEnvio(buscada, punto ?? undefined, deLaDireccion ? { ubicacionDeLaDireccion: true } : undefined);
      // Si mientras tanto la cambió, esta respuesta ya no sirve.
      if (consultaEnCurso.current === consulta) setCotizacion(nueva);
    } catch (err) {
      if (consultaEnCurso.current === consulta) {
        consultaEnCurso.current = ''; // para poder reintentar
        setVistaPrevia(null); // el punto anterior ya no es esta dirección
        setErrorEnvio(mensajeError(err, 'No pudimos calcular el envío.'));
      }
    } finally {
      setCotizando(false);
    }
  };

  // Abre el mapa donde quedó la dirección encontrada. Si no se encontró,
  // en lo más parecido al texto escrito y, si no hay nada, en el local.
  const centroMapa = pinElegido ?? cotizacion?.ubicacion ?? null;
  const puedeAbrirMapa = centroMapa != null || config?.localUbicacion != null;
  const [abriendoMapa, setAbriendoMapa] = useState(false);
  const abrirMapa = async () => {
    let centro = centroMapa;
    let zoom = 17;
    if (!centro && direccion.trim()) {
      setAbriendoMapa(true);
      centro = await ubicarAproximado(direccion.trim());
      setAbriendoMapa(false);
    }
    if (!centro) {
      centro = config?.localUbicacion ?? null;
      zoom = 15;
    }
    if (centro) {
      direccionAlAbrirMapa.current = direccion;
      setMapa({ centro, zoom, pin: centro, irA: null, aviso: null });
    }
  };

  // La dirección se busca sola apenas deja de escribir (como en newyou-app):
  // así la vista previa del mapa y el costo del envío aparecen sin tocar
  // nada. Sin el mapa abierto espera a que tenga calle y altura, para no
  // buscar "Iri" o "Irigoyen" a medias; con el mapa abierto busca igual.
  const mapaAbierto = mapa != null;
  const calleValida = /[a-zñáéíóú]{3,}/i.test(calle);
  const datosCompletos = calleValida && (sinNumero || altura.length > 0) && localidad.trim().length >= 3;
  const debeBuscarSola =
    entrega === 'delivery' &&
    !pinElegido &&
    !(mapaAbierto && direccion === direccionAlAbrirMapa.current) &&
    (datosCompletos || (mapaAbierto && direccion.trim().length >= 4));
  useEffect(() => {
    if (!debeBuscarSola) return;
    const espera = setTimeout(() => void calcularEnvio(null), 900);
    return () => clearTimeout(espera);
  }, [direccion, debeBuscarSola]);

  // Desde que deja de escribir hasta que llega el resultado.
  const buscandoDireccion = cotizando || (debeBuscarSola && !cotizacion && !errorEnvio);

  // Y cuando la encuentra, el mapa y el pin van a la dirección nueva.
  useEffect(() => {
    const ubicacion = cotizacion?.ubicacion;
    if (ubicacion) setVistaPrevia(ubicacion);
    if (ubicacion && !pinElegido) setMapa((actual) => actual && { ...actual, pin: ubicacion, irA: ubicacion, aviso: null });
  }, [cotizacion]);

  // "Ver en Maps": la dirección completa que armó el cliente (calle, altura y
  // localidad, con la provincia para que Google no la confunda), también si
  // marcó un pin. No la que encontró OpenStreetMap: en la zona casi no tiene
  // alturas cargadas y a veces le da otro nombre a la calle.
  const direccionExacta = consultaCompleta(direccion, LOCAL.contextoGoogle) || null;
  // Escribió la altura pero el mapa solo encontró la calle: el punto puede
  // quedar a cuadras de la casa.
  const sinAlturaExacta =
    !!cotizacion && !pinElegido && /\d/.test(direccion.split(',')[0]) && !/\d/.test(cotizacion.direccion);

  // Sin numeración en la calle, la única forma de ubicar la casa es el pin.
  const faltaPin = entrega === 'delivery' && sinNumero && !pinElegido;

  const usarPin = () => {
    if (!mapa) return;
    if (!direccion.trim()) {
      setMapa({ ...mapa, aviso: 'Completá también la calle y la localidad arriba: es lo que ve el repartidor.' });
      return;
    }
    // No movió el pin de la dirección encontrada: queda esa (con su nombre).
    if (cotizacion && cotizacion.ubicacion.lat === mapa.pin.lat && cotizacion.ubicacion.lng === mapa.pin.lng) {
      setMapa(null);
      return;
    }
    setPinElegido(mapa.pin);
    setMapa(null);
    setCotizacion(null);
    void calcularEnvio(mapa.pin);
  };

  const envio = entrega === 'delivery' ? (cotizacion?.costo ?? 0) : 0;
  const metodo = METODOS_PAGO.find((m) => m.id === pago);
  const conMercadoPago = pago != null && METODOS_MERCADO_PAGO.includes(pago);
  const cupon = cuenta?.cupones[0];
  const estadoCupon = cupon ? evaluarCupon(cupon, items) : null;
  const cuponPuesto = usarCupon && estadoCupon?.sirve === true;
  const descuento = cuponPuesto ? (estadoCupon?.descuento ?? 0) : 0;
  const neto = subtotal - descuento;
  const propina = config?.propinaActiva ? Math.round((neto * propinaPorcentaje) / 100) : 0;
  const recargo = metodo?.conRecargo ? Math.round((neto * (config?.recargoLinkPago ?? 0)) / 100) : 0;
  const total = neto + propina + envio + recargo;

  const faltantes = useMemo(() => {
    const f: string[] = [];
    if (!nombre.trim()) f.push('tu nombre');
    if (celular.replace(/\D/g, '').length < 8) f.push('un celular válido');
    if (entrega === 'delivery' && !calleValida) f.push('la calle');
    if (entrega === 'delivery' && !sinNumero && !altura) f.push('la altura');
    if (entrega === 'delivery' && otraLocalidad) f.push('una localidad con delivery (o retirar en el local)');
    else if (entrega === 'delivery' && localidad.trim().length < 3) f.push('la localidad');
    if (entrega === 'delivery' && datosCompletos && faltaPin) f.push('marcar tu casa en el mapa');
    else if (entrega === 'delivery' && datosCompletos && !cotizacion) f.push('calcular el envío');
    if (!pago) f.push('el método de pago');
    return f;
  }, [nombre, celular, entrega, otraLocalidad, calleValida, altura, sinNumero, localidad, datosCompletos, faltaPin, cotizacion, pago]);

  if (items.length === 0) {
    return (
      <View style={styles.vacio}>
        <Text style={styles.vacioTexto}>Tu carrito está vacío.</Text>
        <Button label="Ver menú" onPress={() => router.replace('/menu')} />
      </View>
    );
  }

  const confirmar = async () => {
    setIntentoEnviar(true);
    setError(null);
    if (faltantes.length > 0 || !pago) return;

    setEnviando(true);
    try {
      const creado = await crearPedido({
        nombreCliente: nombre.trim(),
        celularCliente: celular.trim(),
        metodoEntrega: entrega,
        cotizacionEnvioId: entrega === 'delivery' ? cotizacion?.id : undefined,
        detalleDireccion: entrega === 'delivery' ? detalleDireccion.trim() || undefined : undefined,
        metodoPago: pago,
        propinaPorcentaje: propina > 0 ? propinaPorcentaje : undefined,
        cuponId: cuponPuesto ? cupon?.id : undefined,
        observaciones: observaciones.trim() || undefined,
        terminosAceptados: true, // lo dice el texto al lado del botón
        items: items.map((i) => ({
          productoId: i.productoId,
          cantidad: i.cantidad,
          opciones: i.opcionesElegidas.map((o) => ({ grupoId: o.grupoId, opcionId: o.opcionId, cantidad: o.cantidad })),
        })),
      });
      datosGuardados.guardarDatos(nombre.trim(), celular.trim());
      datosGuardados.guardarPedido({
        id: creado.id,
        numero: creado.numero,
        codigo: creado.codigoSeguimiento,
        creadoEn: new Date().toISOString(),
        imagen: items[0].imagen,
      });
      if (entrega === 'delivery') {
        datosGuardados.guardarDireccion({
          calle: limpiarCalle(calle),
          altura,
          sinNumero,
          localidad,
          detalle: detalleDireccion.trim(),
          pin: pinElegido,
        });
      }
      vaciar();
      void cargarStock();
      if (cuenta) void useCuentaStore.getState().cargar().catch(() => {});
      if (!conMercadoPago) {
        router.replace({ pathname: '/pedido/[id]', params: { id: creado.id, c: creado.codigoSeguimiento } });
        return;
      }
      try {
        await abrirPagoMercadoPago(creado.id, creado.codigoSeguimiento);
      } catch (err) {
        // El pedido ya quedó guardado: el seguimiento muestra el error y el
        // botón "Pagar" para reintentar.
        router.replace({
          pathname: '/pedido/[id]',
          params: { id: creado.id, c: creado.codigoSeguimiento, e: mensajeError(err, 'No pudimos abrir Mercado Pago.') },
        });
      }
    } catch (err) {
      setError(mensajeError(err, 'No pudimos enviar tu pedido. Probá de nuevo.'));
      void cargarStock(); // puede ser que alguien se llevó lo último
    } finally {
      setEnviando(false);
    }
  };

  const mostrarError = (condicion: boolean) => intentoEnviar && condicion;

  return (
    <KeyboardAvoidingView style={styles.pantalla} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <EstadoLocalBanner />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 160 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<Recargar />}
      >
        <Contenedor style={styles.contenido}>
          <Seccion titulo="Tus datos" icono="person-outline">
            <Campo
              etiqueta="Nombre y apellido"
              valor={nombre}
              onChange={setNombre}
              error={mostrarError(!nombre.trim())}
              autoComplete="name"
            />
            <Campo
              etiqueta="Celular (WhatsApp)"
              valor={celular}
              onChange={setCelular}
              error={mostrarError(celular.replace(/\D/g, '').length < 8)}
              teclado="phone-pad"
              autoComplete="tel"
              placeholder="11 2345 6789"
            />
          </Seccion>

          <Seccion titulo="Entrega" icono="bicycle-outline">
            <View style={styles.opcionesFila}>
              <Opcion
                seleccionada={entrega === 'retiro_local'}
                onPress={() => setEntrega('retiro_local')}
                icono="storefront-outline"
                titulo="Retiro en el local"
                detalle="Gratis"
              />
              <Opcion
                seleccionada={entrega === 'delivery'}
                onPress={elegirDelivery}
                icono="bicycle-outline"
                titulo="Delivery"
                detalle={sinDelivery ? 'No hay delivery por ahora' : config ? `Hasta ${kmTexto(config.envioKmMaximo)} km` : 'Según la distancia'}
                deshabilitada={sinDelivery}
              />
            </View>

            {entrega === 'retiro_local' ? (
              <View style={styles.aviso}>
                <Ionicons name="location-outline" size={18} color={colors.acento} />
                <Text style={styles.avisoTexto}>Retirás en {config?.direccionLocal ?? 'el local'}.</Text>
              </View>
            ) : (
              <>
                {datosGuardados.direcciones.length > 0 ? (
                  <View style={styles.campo}>
                    <Text style={styles.etiqueta}>Tus direcciones</Text>
                    {datosGuardados.direcciones.map((d) => {
                      const texto = unirDireccion(d.calle, d.sinNumero ? '' : d.altura, d.localidad);
                      const elegida = texto === direccion;
                      return (
                        <View key={texto} style={[styles.guardada, elegida && styles.opcionSeleccionada]}>
                          <Pressable
                            accessibilityRole="radio"
                            accessibilityState={{ selected: elegida }}
                            onPress={() => usarGuardada(d)}
                            style={styles.guardadaElegir}
                          >
                            <Ionicons
                              name={elegida ? 'radio-button-on' : 'radio-button-off'}
                              size={20}
                              color={elegida ? colors.acento : colors.textSecondary}
                            />
                            <Text style={styles.guardadaTexto}>
                              {texto}
                              {d.detalle ? ` (${d.detalle})` : ''}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Borrar ${texto}`}
                            onPress={() => datosGuardados.quitarDireccion(d)}
                            style={styles.guardadaBorrar}
                          >
                            <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
                          </Pressable>
                        </View>
                      );
                    })}
                    <Text style={styles.ayuda}>¿Es otra dirección? Escribila acá abajo y queda guardada para la próxima.</Text>
                  </View>
                ) : null}
                <Campo
                  etiqueta="Calle"
                  valor={calle}
                  onChange={(v) => cambiarPartes({ calle: v.replace(/[()[\]{}"]/g, '').replace(/,/g, ' ') })}
                  onBlur={ordenarCalle}
                  error={mostrarError(!calleValida)}
                  placeholder="Ej: San Ignacio"
                  autoComplete="street-address"
                />
                <View style={styles.opcionesFila}>
                  <View style={{ flex: 1 }}>
                    <Campo
                      etiqueta="Altura"
                      valor={sinNumero ? '' : altura}
                      onChange={(v) => cambiarPartes({ altura: v.replace(/\D/g, '').slice(0, 5) })}
                      onBlur={() => void calcularEnvio()}
                      error={mostrarError(!sinNumero && !altura)}
                      placeholder={sinNumero ? 'S/N' : 'Ej: 663'}
                      teclado="number-pad"
                      deshabilitado={sinNumero}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: sinNumero }}
                    onPress={() => cambiarPartes({ sinNumero: !sinNumero })}
                    style={styles.sinNumero}
                  >
                    <View style={[styles.check, sinNumero && styles.checkActivo]}>
                      {sinNumero ? <Ionicons name="checkmark" size={16} color={colors.sobreAcento} /> : null}
                    </View>
                    <Text style={styles.avisoTexto}>Mi calle no tiene numeración</Text>
                  </Pressable>
                </View>
                <View style={styles.campo}>
                  <Text style={styles.etiqueta}>Localidad</Text>
                  <View style={styles.chips}>
                    {LOCAL.localidadesDelivery.map((l) => (
                      <Chip
                        key={l}
                        label={l}
                        selected={!otraLocalidad && localidad === l}
                        onPress={() => {
                          setOtraLocalidad(false);
                          cambiarPartes({ localidad: l });
                        }}
                      />
                    ))}
                    <Chip
                      label="Otra"
                      selected={otraLocalidad}
                      onPress={() => {
                        setOtraLocalidad(true);
                        cambiarPartes({ localidad: '' });
                      }}
                    />
                  </View>
                  {otraLocalidad ? (
                    <View style={styles.campo}>
                      <Text style={styles.textoError}>
                        Por ahora solo hacemos delivery a {LOCAL.localidadesDelivery.join(', ')}. Podés retirar tu pedido en el local.
                      </Text>
                      <Button
                        label="Retirar en el local"
                        variante="contorno"
                        onPress={() => {
                          setOtraLocalidad(false);
                          setEntrega('retiro_local');
                        }}
                      />
                    </View>
                  ) : null}
                  {!otraLocalidad && mostrarError(localidad.trim().length < 3) ? <Text style={styles.textoError}>Elegí tu localidad</Text> : null}
                </View>
                {sinNumero && !pinElegido && datosCompletos ? (
                  <View style={styles.campo}>
                    <Text style={mostrarError(true) ? styles.textoError : styles.ayuda}>
                      Sin numeración necesitamos que marques tu casa en el mapa.
                    </Text>
                    {!mapa ? (
                      <Button
                        label={abriendoMapa ? 'Abriendo el mapa…' : 'Marcar mi casa en el mapa'}
                        variante="contorno"
                        disabled={abriendoMapa}
                        onPress={() => void abrirMapa()}
                      />
                    ) : null}
                  </View>
                ) : null}
                {!mapa ? (
                  <VistaPreviaDireccion punto={vistaPrevia} direccionExacta={direccionExacta} buscando={buscandoDireccion} />
                ) : null}
                {mapa ? (
                  <View style={styles.campo}>
                    <Text style={styles.ayuda}>
                      Mové el pin hasta tu casa (o tocá el mapa donde está). Si tu calle no tiene nombre en el mapa, guiate
                      por las calles de alrededor. Desde el celular, "Estoy acá" usa tu GPS.
                    </Text>
                    <MapaUbicacion
                      centro={mapa.centro}
                      irA={mapa.irA}
                      local={config?.localUbicacion ?? null}
                      zoom={mapa.zoom}
                      onMensaje={(m) =>
                        setMapa((actual) =>
                          actual &&
                          ('error' in m
                            ? { ...actual, aviso: m.error }
                            : { ...actual, pin: { lat: m.lat, lng: m.lng }, aviso: m.aviso ?? null })
                        )
                      }
                    />
                    {buscandoDireccion ? (
                      <View style={styles.aviso}>
                        <ActivityIndicator color={colors.acento} />
                        <Text style={styles.avisoTexto}>Buscando la dirección…</Text>
                      </View>
                    ) : errorEnvio ? (
                      <Text style={styles.textoError}>{errorEnvio}</Text>
                    ) : cotizacion ? (
                      <Text style={styles.ayuda}>
                        {cotizacion.direccion} · {kmTexto(cotizacion.distanciaKm)} km · envío {formatPrice(cotizacion.costo)}
                      </Text>
                    ) : null}
                    {mapa.aviso ? <Text style={styles.textoError}>{mapa.aviso}</Text> : null}
                    <Button
                      label="Ver en Maps"
                      variante="contorno"
                      disabled={!direccionExacta}
                      onPress={() => direccionExacta && void abrirDireccionEnMapa(direccionExacta)}
                      icono={<Ionicons name="map-outline" size={18} color={colors.acento} />}
                      style={{ paddingVertical: 10 }}
                    />
                    <View style={styles.opcionesFila}>
                      <Button label="Cancelar" variante="contorno" onPress={() => setMapa(null)} style={{ flex: 1 }} />
                      <Button label="Usar esta ubicación" onPress={usarPin} style={{ flex: 1 }} />
                    </View>
                  </View>
                ) : cotizacion ? (
                  <View style={styles.cotizacion}>
                    <Ionicons name="location" size={18} color={colors.acento} />
                    <View style={{ flex: 1, gap: 2 }}>
                      {/* Siempre lo que escribió: lo que hay en el pin puede tener otro nombre en el mapa
                          (ej. OpenStreetMap llama "French" a un tramo de Adolfo Alsina). */}
                      <Text style={styles.cotizacionDireccion}>{direccion}</Text>
                      {pinElegido ? <Text style={styles.ayuda}>📍 Ubicación marcada en el mapa</Text> : null}
                      <Text style={styles.ayuda}>
                        {kmTexto(cotizacion.distanciaKm)} km del local · envío {formatPrice(cotizacion.costo)}.
                      </Text>
                      {sinAlturaExacta ? (
                        <Text style={styles.textoError}>
                          El mapa no tiene cargada esa altura y ubicó solo la calle: el punto puede estar a unas cuadras. Tocá
                          "Ver en Maps" para comprobarla y, si no es ahí, marcá tu casa.
                        </Text>
                      ) : null}
                      <Text style={styles.enlace} onPress={() => void abrirMapa()} accessibilityRole="button">
                        {pinElegido ? 'Mover el pin en el mapa' : '¿No es ahí? Marcá tu casa en el mapa'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.campo}>
                    <Button
                      label={cotizando ? 'Calculando…' : 'Calcular envío'}
                      variante="contorno"
                      disabled={!datosCompletos || cotizando}
                      onPress={() => void calcularEnvio()}
                      icono={cotizando ? <ActivityIndicator color={colors.acento} /> : undefined}
                    />
                    {errorEnvio ? (
                      <Text style={styles.textoError}>{errorEnvio}</Text>
                    ) : mostrarError(datosCompletos) ? (
                      <Text style={styles.textoError}>Calculá el envío para continuar</Text>
                    ) : null}
                    {puedeAbrirMapa ? (
                      errorEnvio ? (
                        <Button
                          label={abriendoMapa ? 'Abriendo el mapa…' : 'Marcar mi casa en el mapa'}
                          variante="contorno"
                          disabled={abriendoMapa}
                          onPress={() => void abrirMapa()}
                        />
                      ) : (
                        <Text style={styles.enlace} onPress={() => void abrirMapa()} accessibilityRole="button">
                          {abriendoMapa ? 'Abriendo el mapa…' : '¿No te encuentra? Marcá tu casa en el mapa'}
                        </Text>
                      )
                    ) : null}
                  </View>
                )}
                <Campo
                  etiqueta="Piso, depto, lote o timbre (opcional)"
                  valor={detalleDireccion}
                  onChange={setDetalleDireccion}
                  placeholder="Ej: 3° B, lote 12, portón verde"
                />
                <Text style={styles.ayuda}>La calle y la altura van arriba: acá solo lo que ayuda a encontrar la puerta.</Text>
              </>
            )}
          </Seccion>

          <Seccion titulo="Pago" icono="card-outline">
            <View style={styles.opcionesGrilla}>
              {METODOS_PAGO.map((m) => (
                <Opcion
                  key={m.id}
                  seleccionada={pago === m.id}
                  onPress={() => setPago(m.id)}
                  icono={m.icono}
                  titulo={m.titulo}
                  detalle={m.conRecargo && config ? `${m.detalle} · +${config.recargoLinkPago}%` : m.detalle}
                />
              ))}
            </View>
            {mostrarError(!pago) ? <Text style={styles.textoError}>Elegí cómo vas a pagar</Text> : null}
            {pago === 'billetera_virtual_alias' ? (
              <View style={styles.aviso}>
                <Ionicons name="swap-horizontal-outline" size={18} color={colors.acento} />
                <Text style={styles.avisoTexto}>Al confirmar te mostramos los datos para transferir.</Text>
              </View>
            ) : null}
            {conMercadoPago ? (
              <View style={styles.aviso}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.acento} />
                <Text style={styles.avisoTexto}>
                  Al confirmar te llevamos a Mercado Pago para pagar de forma segura. El local recibe tu pedido cuando se
                  aprueba el pago.
                </Text>
              </View>
            ) : null}
          </Seccion>

          {cupon && estadoCupon ? (
            <Seccion titulo="Cupón" icono="gift-outline">
              <View style={styles.cupon}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.opcionTitulo}>{TITULO_CUPON[cupon.tipo]}</Text>
                  <Text style={styles.avisoTexto}>{cuponPuesto ? 'Aplicado a este pedido.' : estadoCupon.motivo}</Text>
                </View>
                <Button
                  label={!estadoCupon.sirve ? 'Ver menú' : cuponPuesto ? 'Quitar' : 'Usar'}
                  variante={estadoCupon.sirve && !cuponPuesto ? 'primario' : 'contorno'}
                  onPress={() => (estadoCupon.sirve ? setUsarCupon(!cuponPuesto) : router.replace('/'))}
                  style={styles.cuponBoton}
                />
              </View>
            </Seccion>
          ) : null}

          {config?.propinaActiva ? (
            <Seccion titulo="Propina para el local" icono="heart-outline">
              <View style={styles.opcionesFila} accessibilityRole="radiogroup">
                {PROPINAS.map((p) => {
                  const elegida = p === propinaPorcentaje;
                  return (
                    <Pressable
                      key={p}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: elegida }}
                      accessibilityLabel={p === 0 ? 'Sin propina' : `Propina del ${p}%`}
                      onPress={() => setPropinaPorcentaje(p)}
                      style={[styles.propina, elegida && styles.opcionSeleccionada]}
                    >
                      <Text style={[styles.opcionTitulo, elegida && { color: colors.acento }]}>{p === 0 ? 'Sin' : `${p}%`}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Seccion>
          ) : null}

          <Seccion titulo="Observaciones" icono="chatbox-ellipses-outline">
            <TextInput
              value={observaciones}
              onChangeText={setObservaciones}
              placeholder="Ej: soy alérgica a los camarones, sin salsa, timbre 2B…"
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={300}
              style={[styles.input, styles.inputMultilinea]}
            />
          </Seccion>

          <Seccion titulo="Resumen" icono="receipt-outline">
            {items.map((i) => (
              <View key={i.key} style={styles.lineaItem}>
                <Text style={styles.itemTexto} numberOfLines={1}>
                  {i.cantidad}× {i.nombre}
                </Text>
                <Text style={styles.itemPrecio}>{formatPrice(i.precioUnitario * i.cantidad)}</Text>
              </View>
            ))}
            <View style={styles.separador} />
            <Linea etiqueta="Subtotal" valor={formatPrice(subtotal)} />
            <Linea
              etiqueta="Envío"
              valor={entrega === 'retiro_local' ? 'Gratis' : cotizacion ? formatPrice(envio) : 'Calculá el envío'}
            />
            {cuponPuesto && cupon ? (
              <Linea etiqueta={`Cupón: ${TITULO_CUPON[cupon.tipo].toLowerCase()}`} valor={descuento > 0 ? `−${formatPrice(descuento)}` : 'Gratis'} />
            ) : null}
            {propina > 0 ? <Linea etiqueta={`Propina (${propinaPorcentaje}%)`} valor={formatPrice(propina)} /> : null}
            {recargo > 0 ? <Linea etiqueta={`Recargo Mercado Pago (${config?.recargoLinkPago}%)`} valor={formatPrice(recargo)} /> : null}
            <View style={styles.lineaTotal}>
              <Text style={styles.totalEtiqueta}>Total</Text>
              <Text style={styles.totalValor}>{formatPrice(total)}</Text>
            </View>
          </Seccion>

          <Text style={styles.terminosTexto}>
            Al confirmar el pedido aceptás los{' '}
            <Text style={styles.terminosEnlace} onPress={() => setVerTerminos(true)} accessibilityRole="link">
              términos y condiciones
            </Text>
            .
          </Text>
        </Contenedor>
      </ScrollView>

      <TerminosModal
        visible={verTerminos}
        onCerrar={() => setVerTerminos(false)}
      />

      <View style={[styles.barra, { paddingBottom: insets.bottom + spacing.md }]}>
        <Contenedor style={styles.barraContenido}>
          {faltan.length ? <FaltaStock faltan={faltan} /> : error ? <Text style={styles.errorEnvio}>{error}</Text> : null}
          {intentoEnviar && faltantes.length > 0 ? (
            <Text style={styles.faltantes}>Falta: {faltantes.join(', ')}.</Text>
          ) : null}
          <Button
            label={
              enviando
                ? conMercadoPago
                  ? 'Abriendo Mercado Pago…'
                  : 'Enviando…'
                : !abierto
                  ? 'El local está cerrado'
                  : conMercadoPago
                    ? `Pagar ${formatPrice(total)} con Mercado Pago`
                    : `Confirmar pedido · ${formatPrice(total)}`
            }
            onPress={confirmar}
            disabled={enviando || !abierto || faltan.length > 0}
            icono={enviando ? <ActivityIndicator color={colors.sobreAcento} /> : undefined}
          />
        </Contenedor>
      </View>
    </KeyboardAvoidingView>
  );
}

const kmTexto = (km: number) => km.toLocaleString('es-AR', { maximumFractionDigits: 1 });

// "  adolfo   alsina " → "adolfo alsina"
const limpiarCalle = (texto: string) => texto.replace(/\s+/g, ' ').trim();

// Calle + altura + localidad → "Adolfo Alsina 3048, Manuel Alberti": lo que se
// busca en el mapa y lo que ve recepción.
const unirDireccion = (calle: string, altura: string, localidad: string) => {
  const principal = [limpiarCalle(calle), altura].filter(Boolean).join(' ');
  return principal ? [principal, localidad.trim()].filter(Boolean).join(', ') : '';
};

function Seccion({ titulo, icono, children }: { titulo: string; icono: keyof typeof Ionicons.glyphMap; children: ReactNode }) {
  return (
    <View style={styles.seccion}>
      <View style={styles.seccionEncabezado}>
        <Ionicons name={icono} size={20} color={colors.acento} />
        <Text style={styles.seccionTitulo}>{titulo}</Text>
      </View>
      {children}
    </View>
  );
}

function Campo({
  etiqueta,
  valor,
  onChange,
  onBlur,
  error,
  placeholder,
  teclado,
  autoComplete,
  deshabilitado,
}: {
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  error?: boolean;
  placeholder?: string;
  teclado?: 'phone-pad' | 'number-pad';
  deshabilitado?: boolean;
  autoComplete?: 'name' | 'tel' | 'street-address';
}) {
  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <TextInput
        value={valor}
        onChangeText={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={teclado}
        autoComplete={autoComplete}
        editable={!deshabilitado}
        style={[styles.input, error && styles.inputError, deshabilitado && { opacity: 0.5 }]}
      />
      {error ? <Text style={styles.textoError}>Completá este dato</Text> : null}
    </View>
  );
}

function Opcion({
  seleccionada,
  onPress,
  icono,
  titulo,
  detalle,
  deshabilitada,
}: {
  seleccionada: boolean;
  onPress: () => void;
  icono: keyof typeof Ionicons.glyphMap;
  titulo: string;
  detalle: string;
  deshabilitada?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: seleccionada, disabled: deshabilitada }}
      disabled={deshabilitada}
      onPress={onPress}
      style={[styles.opcion, seleccionada && styles.opcionSeleccionada, deshabilitada && styles.opcionDeshabilitada]}
    >
      <Ionicons name={icono} size={22} color={seleccionada ? colors.acento : colors.textSecondary} />
      <Text style={styles.opcionTitulo}>{titulo}</Text>
      <Text style={styles.opcionDetalle}>{detalle}</Text>
    </Pressable>
  );
}

function Linea({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={styles.lineaItem}>
      <Text style={styles.lineaEtiqueta}>{etiqueta}</Text>
      <Text style={styles.lineaValor}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { maxWidth: 720, gap: spacing.md, paddingTop: spacing.md },
  vacio: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  vacioTexto: { color: colors.textSecondary, fontSize: 16 },

  seccion: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  seccionEncabezado: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  seccionTitulo: { color: colors.textPrimary, fontSize: 17, fontWeight: '700' },

  campo: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sinNumero: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 22 },
  etiqueta: { color: colors.textSecondary, fontSize: 13, fontWeight: '500' },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontSize: 15,
  },
  inputMultilinea: { minHeight: 90, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  textoError: { color: colors.danger, fontSize: 12 },
  ayuda: { color: colors.textMuted, fontSize: 12 },

  opcionesFila: { flexDirection: 'row', gap: spacing.sm },
  opcionesGrilla: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  opcion: {
    flexGrow: 1,
    flexBasis: '46%',
    gap: 4,
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
  },
  opcionSeleccionada: { borderColor: colors.acento, backgroundColor: acentoAlpha(0.08) },
  opcionDeshabilitada: { opacity: 0.5 },
  opcionTitulo: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  opcionDetalle: { color: colors.textMuted, fontSize: 12 },

  cupon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: 12,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.acento,
  },
  cuponBoton: { paddingHorizontal: spacing.md, paddingVertical: 10 },
  propina: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
  },
  guardada: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
  },
  guardadaElegir: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingVertical: 8 },
  guardadaTexto: { flex: 1, color: colors.textPrimary, fontSize: 14 },
  guardadaBorrar: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },

  aviso: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cotizacion: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: acentoAlpha(0.06),
    borderWidth: 1,
    borderColor: acentoAlpha(0.2),
  },
  cotizacionDireccion: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  enlace: { color: colors.acento, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  avisoTexto: { color: colors.textSecondary, fontSize: 14, flex: 1 },

  lineaItem: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  itemTexto: { color: colors.textSecondary, fontSize: 14, flex: 1 },
  itemPrecio: { color: colors.textPrimary, fontSize: 14 },
  separador: { height: 1, backgroundColor: colors.border },
  lineaEtiqueta: { color: colors.textSecondary, fontSize: 14 },
  lineaValor: { color: colors.textPrimary, fontSize: 14, fontWeight: '500' },
  lineaTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: spacing.xs },
  totalEtiqueta: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  totalValor: { color: colors.acento, fontSize: 22, fontWeight: '700' },

  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkActivo: { backgroundColor: colors.acento, borderColor: colors.acento },
  terminosTexto: { paddingHorizontal: spacing.xs, color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  terminosEnlace: { color: colors.acento, fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },

  barra: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  barraContenido: { maxWidth: 720, gap: spacing.sm },
  faltantes: { color: colors.warning, fontSize: 13, textAlign: 'center' },
  errorEnvio: { color: colors.danger, fontSize: 14, textAlign: 'center', fontWeight: '600' },
});
