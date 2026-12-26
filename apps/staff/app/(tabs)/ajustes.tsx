import { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { guardarHorario, mensajeError, pausarRecepcion } from '@sabor/api-client';
import { Button, colors, Recargar, Text } from '@sabor/ui';
import { describirMomento, estaAbierto, HORAS_DEL_DIA, pausaVigente } from '@sabor/utils';

import { Caja } from '../../components/Caja';
import { CobrosPanel } from '../../components/CobrosPanel';
import { CompuPrincipalPanel } from '../../components/CompuPrincipalPanel';
import { DescargarApk } from '../../components/DescargarApk';
import { Desplegable } from '../../components/Desplegable';
import { EnvioPanel, WhatsAppDelivery } from '../../components/EnvioPanel';
import { InstalarPanel } from '../../components/InstalarPanel';
import { Campo, Interruptor, piezas } from '../../components/piezas';
import { usePagina } from '../../constants/panel';
import { useCompuApagada } from '../../services/compuPrincipal';
import { activarAvisos, pedirPermisoEscritorio, useAvisosStore } from '../../services/notificaciones';
import { useLocalStore } from '../../stores/useLocalStore';
import { probarSonido } from '../../stores/usePedidosEnVivo';
import { useSesionStore } from '../../stores/useSesionStore';
import { useSonidoStore } from '../../stores/useSonidoStore';

// RF-13 (cerrar tienda), tarifa de envío por km, avisos y cuenta. Los ingredientes agotados están en Menú.
export default function Ajustes() {
  const { perfil, salir } = useSesionStore();
  const esDuena = perfil?.rol === 'dueña';
  const avisos = useAvisosStore();
  const sonido = useSonidoStore();
  const compuApagada = useCompuApagada();
  const { contenido, dosColumnas } = usePagina();
  const { config, cargar, error: errorConfig } = useLocalStore();
  const [mensajePausa, setMensajePausa] = useState('');
  const [horario, setHorario] = useState<{ apertura: string; cierre: string } | null>(null);
  const [, setTic] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Recalcula cada minuto: el local abre y cierra solo con el horario.
  useEffect(() => {
    const intervalo = setInterval(() => setTic((t) => t + 1), 60_000);
    return () => clearInterval(intervalo);
  }, []);

  const ejecutar = async (accion: () => Promise<unknown>) => {
    setError(null);
    try {
      await accion();
      await cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  const enHorario = config ? estaAbierto({ apertura: config.horarioApertura, cierre: config.horarioCierre }) : false;
  const cerradoAMano = config ? pausaVigente(config) : false;
  const apertura = horario?.apertura ?? config?.horarioApertura ?? '';
  const cierre = horario?.cierre ?? config?.horarioCierre ?? '';
  const horarioCambiado = config != null && (apertura !== config.horarioApertura || cierre !== config.horarioCierre);
  const opcionesHora = HORAS_DEL_DIA.map((h) => ({ id: h, label: h }));

  const recepcion = (
    <Caja titulo="Recepción de pedidos" icono="receipt-outline">
      {config ? (
        <>
          <Text style={[piezas.texto, { fontSize: 15, fontWeight: '600' }]}>
            {cerradoAMano
              ? `Cerrado a mano. Abre solo ${config.pausadoHasta ? describirMomento(config.pausadoHasta) : 'cuando lo vuelvas a activar'}.`
              : !enHorario
                ? `Cerrado por horario. Abre solo a las ${config.horarioApertura}.`
                : compuApagada
                  ? 'Cerrado: la compu principal está apagada. Abre solo cuando vuelva.'
                  : `Abierto. Cierra solo a las ${config.horarioCierre}.`}
          </Text>
          <View style={piezas.linea}>
            <Text style={piezas.texto}>Recibir pedidos</Text>
            <Interruptor
              etiqueta="Recibir pedidos"
              valor={!cerradoAMano}
              onCambio={(recibir) => void ejecutar(() => pausarRecepcion(!recibir, mensajePausa.trim() || undefined))}
            />
          </View>
          {cerradoAMano && config.mensajePausa ? (
            <Text style={piezas.ayuda}>Mensaje a los clientes: “{config.mensajePausa}”</Text>
          ) : (
            <Campo
              etiqueta="Mensaje para los clientes al cerrar"
              value={mensajePausa}
              onChangeText={setMensajePausa}
              maxLength={80}
              placeholder="Opcional. Ej: cocina saturada"
            />
          )}
        </>
      ) : (
        <Text style={piezas.ayuda}>Cargando…</Text>
      )}
    </Caja>
  );

  const atencion = config ? (
    <Caja titulo="Horario de atención" icono="time-outline">
      <Text style={piezas.ayuda}>Todos los días. El local abre y cierra solo.</Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={styles.hora}>
          <Text style={piezas.etiqueta}>Abre</Text>
          <Desplegable titulo="Abre" valor={apertura} opciones={opcionesHora} onChange={(h) => setHorario({ apertura: h, cierre })} />
        </View>
        <View style={styles.hora}>
          <Text style={piezas.etiqueta}>Cierra</Text>
          <Desplegable titulo="Cierra" valor={cierre} opciones={opcionesHora} onChange={(h) => setHorario({ apertura, cierre: h })} />
        </View>
      </View>
      {apertura === cierre ? <Text style={piezas.error}>La hora de abrir y la de cerrar tienen que ser distintas.</Text> : null}
      {horarioCambiado ? (
        <View style={piezas.dosBotones}>
          <Button label="Descartar" variante="contorno" onPress={() => setHorario(null)} style={piezas.medio} />
          <Button
            label="Guardar"
            disabled={apertura === cierre}
            onPress={() =>
              void ejecutar(async () => {
                await guardarHorario(apertura, cierre);
                setHorario(null);
              })
            }
            style={piezas.medio}
          />
        </View>
      ) : null}
    </Caja>
  ) : null;

  const web = Platform.OS === 'web';
  const avisosPedidos = (
    <Caja titulo="Avisos de pedidos" icono="notifications-outline">
      <Text style={piezas.ayuda}>Cada pedido nuevo suena y avisa hasta que lo abrís, en cualquier pantalla del panel.</Text>
      <View style={piezas.linea}>
        <Text style={piezas.texto}>Sonido de pedido nuevo</Text>
        <Interruptor etiqueta="Sonido de pedido nuevo" valor={sonido.activo} onCambio={sonido.setActivo} />
      </View>
      <Button
        label="Probar"
        variante="contorno"
        icono={<Ionicons name="volume-high-outline" size={20} color={colors.acento} />}
        onPress={probarSonido}
        style={styles.boton}
      />
      {avisos.estado === 'activos' || avisos.estado === 'desconocido' ? null : (
        <>
          <Text style={piezas.ayuda}>
            {web ? 'Para que también avise con otra ventana abierta, permití las notificaciones.' : 'Este celular no avisa con la app cerrada.'}
            {avisos.detalle && !(web && avisos.estado === 'sin_permiso') ? ` ${avisos.detalle}` : ''}
          </Text>
          {avisos.estado === 'sin_permiso' ? (
            <Button
              label={web ? 'Activar notificaciones' : 'Abrir ajustes del celular'}
              variante="contorno"
              onPress={() => void (web ? pedirPermisoEscritorio() : Linking.openSettings())}
              style={styles.boton}
            />
          ) : avisos.estado === 'error' ? (
            <Button label="Reintentar" variante="contorno" onPress={() => void activarAvisos()} style={styles.boton} />
          ) : null}
        </>
      )}
    </Caja>
  );

  const cuenta = (
    <Caja titulo="Cuenta" icono="person-outline">
      <View>
        <Text style={[piezas.fuerte, { fontSize: 15 }]}>{esDuena ? 'Dueña' : 'Recepción'}</Text>
        <Text style={piezas.ayuda}>{perfil?.email}</Text>
      </View>
      <Text style={piezas.ayuda}>
        {esDuena
          ? 'Ves todo el panel. Recepción no ve las ventas, las promociones, los envíos ni los datos bancarios.'
          : 'Ves los pedidos, el menú y los rellenos. Las ventas las ve solo la dueña.'}
      </Text>
      <Button
        label="Cerrar sesión"
        variante="contorno"
        icono={<Ionicons name="log-out-outline" size={20} color={colors.acento} />}
        onPress={() => void salir()}
        style={styles.boton}
      />
    </Caja>
  );

  const envios =
    esDuena && config ? (
      <EnvioPanel config={config} onGuardado={cargar} />
    ) : (
      <Caja titulo="Delivery" icono="bicycle-outline">
        <WhatsAppDelivery />
      </Caja>
    );
  const cobros = esDuena && config ? <CobrosPanel config={config} onGuardado={cargar} /> : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={contenido}
      keyboardShouldPersistTaps="handled"
      refreshControl={<Recargar />}
    >
      {error || errorConfig ? <Text style={piezas.error}>{error ?? errorConfig}</Text> : null}
      <View style={[{ gap: 16 }, dosColumnas && { flexDirection: 'row' }]}>
        <View style={[styles.columna, dosColumnas && { flex: 1 }]}>
          {recepcion}
          <CompuPrincipalPanel />
          {atencion}
          {avisosPedidos}
        </View>
        <View style={[styles.columna, dosColumnas && { flex: 1 }]}>
          {envios}
          {cobros}
          <DescargarApk />
          <InstalarPanel />
          {cuenta}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  columna: { gap: 16, minWidth: 0 },
  hora: { flex: 1, minWidth: 0, gap: 6 },
  boton: { minHeight: 48, paddingVertical: 8 },
});
