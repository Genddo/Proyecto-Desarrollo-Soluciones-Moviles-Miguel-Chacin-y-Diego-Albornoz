import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api from '../services/api';
import { usePreferences } from '../context/PreferencesContext';

function formatDateDisplay(rawDate) {
  if (!rawDate) return 'Fecha no disponible';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  return d.toLocaleString('es-CL', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HistoryScreen() {
  const { activeColors } = usePreferences();
  const styles = useMemo(() => createStyles(activeColors), [activeColors]);

  const [records, setRecords] = useState([]);
  const [lines, setLines] = useState([]);
  const [selectedLineId, setSelectedLineId] = useState(null);
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);

  const loadLines = useCallback(async () => {
    try {
      const res = await api.get('/red/lines');
      const raw = res.data?.data ?? res.data;
      const list = Array.isArray(raw) ? raw : raw?.lines ?? [];
      setLines(list);
    } catch (e) {
      setLines([]);
    }
  }, []);

  const loadHistory = useCallback(
    async (lineId = selectedLineId, dateStr = fechaFiltro) => {
      try {
        setLoading(true);
        setErrorMsg('');
        const params = {};
        if (lineId) params.idLinea = lineId;
        if (dateStr.trim()) params.fecha = dateStr.trim();

        const res = await api.get('/history', { params });
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setRecords(list);
      } catch (e) {
        setRecords([]);
        setErrorMsg(
          e.response?.data?.message ||
            'No se pudo cargar tu historial personal.'
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedLineId, fechaFiltro]
  );

  useFocusEffect(
    useCallback(() => {
      loadLines();
      loadHistory(selectedLineId, fechaFiltro);
    }, [loadLines, loadHistory, selectedLineId, fechaFiltro])
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Historial personal</Text>
        <Text style={styles.subtitle}>
          Tus viajes vinculados y solicitudes anteriores, ordenados desde el más reciente.
        </Text>

        <View style={styles.filterCard}>
          <Text style={styles.filterLabel}>Filtrar por fecha (AAAA-MM-DD)</Text>
          <View style={styles.dateRow}>
            <TextInput
              style={styles.dateInput}
              value={fechaFiltro}
              onChangeText={setFechaFiltro}
              placeholder="Ej: 2026-12-08"
              placeholderTextColor="#6B7280"
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={styles.applyBtn}
              onPress={() => loadHistory(selectedLineId, fechaFiltro)}
            >
              <Text style={styles.applyBtnText}>Aplicar</Text>
            </TouchableOpacity>
            {fechaFiltro ? (
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() => {
                  setFechaFiltro('');
                  loadHistory(selectedLineId, '');
                }}
              >
                <Text style={styles.clearBtnText}>Limpiar</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <Text style={styles.filterLabel}>Filtrar por línea</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.lineStrip}
          >
            <TouchableOpacity
              style={[
                styles.lineChip,
                selectedLineId === null && styles.lineChipActive,
              ]}
              onPress={() => {
                setSelectedLineId(null);
                loadHistory(null, fechaFiltro);
              }}
            >
              <Text style={styles.lineChipText}>Todas</Text>
            </TouchableOpacity>

            {lines.map((line) => (
              <TouchableOpacity
                key={String(line.id_linea)}
                style={[
                  styles.lineChip,
                  selectedLineId === line.id_linea && styles.lineChipActive,
                ]}
                onPress={() => {
                  setSelectedLineId(line.id_linea);
                  loadHistory(line.id_linea, fechaFiltro);
                }}
              >
                <Text style={styles.lineChipText}>
                  {line.codigo || line.nombre || `Línea #${line.id_linea}`}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color={activeColors.text}
            style={styles.loader}
          />
        ) : errorMsg ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{errorMsg}</Text>
          </View>
        ) : records.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              No tienes viajes o solicitudes registradas con este filtro.
            </Text>
          </View>
        ) : (
          records.map((item) => {
            const stopText = item.paradero_solicitado
              ? `${item.paradero_solicitado.codigo ? `${item.paradero_solicitado.codigo} · ` : ''}${item.paradero_solicitado.nombre}`
              : 'Sin paradero solicitado';

            return (
              <TouchableOpacity
                key={String(item.id_registro)}
                style={styles.recordCard}
                onPress={() => setSelectedItem(item)}
              >
                <View style={styles.cardTopRow}>
                  <Text style={styles.dateText}>
                    {formatDateDisplay(item.fecha)}
                  </Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.estado_final}</Text>
                  </View>
                </View>

                <Text style={styles.lineTitle}>
                  Línea {item.linea?.codigo} · {item.linea?.nombre}
                </Text>
                <Text style={styles.detailLine}>
                  Recorrido: {item.recorrido?.nombre}
                  {item.recorrido?.sentido ? ` (${item.recorrido.sentido})` : ''}
                </Text>
                <Text style={styles.detailLine}>
                  Paradero solicitado: {stopText}
                </Text>
                <Text style={styles.disclaimerText}>
                  * Paradero solicitado; no implica descenso confirmado.
                </Text>
                <Text style={styles.detailLine}>
                  Cierre: {item.motivo_cierre}
                </Text>
                <Text style={styles.tapHint}>Toca para ver detalle</Text>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={Boolean(selectedItem)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedItem(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Detalle del registro</Text>

            {selectedItem ? (
              <ScrollView>
                <Text style={styles.modalLine}>
                  <Text style={styles.bold}>Fecha:</Text>{' '}
                  {formatDateDisplay(selectedItem.fecha)}
                </Text>
                <Text style={styles.modalLine}>
                  <Text style={styles.bold}>Línea:</Text>{' '}
                  {selectedItem.linea?.codigo} · {selectedItem.linea?.nombre}
                </Text>
                <Text style={styles.modalLine}>
                  <Text style={styles.bold}>Recorrido:</Text>{' '}
                  {selectedItem.recorrido?.nombre}
                </Text>
                {selectedItem.vehiculo?.identificador ? (
                  <Text style={styles.modalLine}>
                    <Text style={styles.bold}>Vehículo:</Text>{' '}
                    {selectedItem.vehiculo.identificador}
                    {selectedItem.vehiculo.patente
                      ? ` (${selectedItem.vehiculo.patente})`
                      : ''}
                  </Text>
                ) : null}
                <Text style={styles.modalLine}>
                  <Text style={styles.bold}>Paradero solicitado:</Text>{' '}
                  {selectedItem.paradero_solicitado
                    ? `${selectedItem.paradero_solicitado.codigo ? `${selectedItem.paradero_solicitado.codigo} · ` : ''}${selectedItem.paradero_solicitado.nombre}`
                    : 'Ninguno'}
                </Text>
                <Text style={styles.disclaimerText}>
                  Nota: El paradero solicitado corresponde a tu aviso en la app, no a una bajada confirmada.
                </Text>
                <Text style={styles.modalLine}>
                  <Text style={styles.bold}>Estado final:</Text>{' '}
                  {selectedItem.estado_final}
                </Text>
                <Text style={styles.modalLine}>
                  <Text style={styles.bold}>Motivo de cierre:</Text>{' '}
                  {selectedItem.motivo_cierre}
                </Text>
              </ScrollView>
            ) : null}

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setSelectedItem(null)}
            >
              <Text style={styles.applyBtnText}>Cerrar detalle</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (palette) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: palette.background,
    },
    container: {
      flexGrow: 1,
      padding: 18,
      backgroundColor: palette.background,
    },
    title: {
      fontSize: 22,
      fontWeight: 'bold',
      color: palette.text,
      marginBottom: 4,
    },
    subtitle: {
      fontSize: 13,
      color: palette.text,
      marginBottom: 14,
    },
    filterCard: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 12,
      padding: 14,
      marginBottom: 14,
    },
    filterLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: palette.text,
      marginBottom: 6,
    },
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },
    dateInput: {
      flex: 1,
      minHeight: 40,
      backgroundColor: palette.background,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      color: palette.text,
      marginRight: 8,
    },
    applyBtn: {
      backgroundColor: palette.primary,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      marginRight: 6,
    },
    applyBtnText: {
      color: palette.text,
      fontWeight: 'bold',
      fontSize: 12,
    },
    clearBtn: {
      backgroundColor: palette.background,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 9,
    },
    clearBtnText: {
      color: palette.text,
      fontSize: 12,
    },
    lineStrip: {
      maxHeight: 40,
    },
    lineChip: {
      backgroundColor: palette.background,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 6,
      marginRight: 8,
      justifyContent: 'center',
    },
    lineChipActive: {
      backgroundColor: palette.primary,
    },
    lineChipText: {
      color: palette.text,
      fontSize: 12,
      fontWeight: '600',
    },
    loader: {
      marginTop: 24,
    },
    emptyCard: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 12,
      padding: 18,
      alignItems: 'center',
    },
    emptyText: {
      color: palette.text,
      fontSize: 14,
      textAlign: 'center',
    },
    recordCard: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 12,
      padding: 14,
      marginBottom: 12,
    },
    cardTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    dateText: {
      fontSize: 12,
      fontWeight: '600',
      color: palette.text,
    },
    badge: {
      backgroundColor: palette.primary,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 10,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeText: {
      fontSize: 11,
      fontWeight: 'bold',
      color: palette.text,
    },
    lineTitle: {
      fontSize: 16,
      fontWeight: 'bold',
      color: palette.text,
      marginBottom: 4,
    },
    detailLine: {
      fontSize: 13,
      color: palette.text,
      marginBottom: 3,
    },
    disclaimerText: {
      fontSize: 11,
      fontStyle: 'italic',
      color: palette.text,
      marginVertical: 4,
    },
    tapHint: {
      fontSize: 12,
      fontWeight: '600',
      color: palette.text,
      marginTop: 6,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'center',
      padding: 20,
    },
    modalBox: {
      backgroundColor: palette.surface,
      borderWidth: 1.5,
      borderColor: palette.text,
      borderRadius: 14,
      padding: 18,
      maxHeight: '80%',
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: palette.text,
      marginBottom: 12,
    },
    modalLine: {
      fontSize: 14,
      color: palette.text,
      marginBottom: 8,
    },
    bold: {
      fontWeight: 'bold',
    },
    closeModalBtn: {
      marginTop: 12,
      backgroundColor: palette.primary,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 10,
      padding: 12,
      alignItems: 'center',
    },
  });