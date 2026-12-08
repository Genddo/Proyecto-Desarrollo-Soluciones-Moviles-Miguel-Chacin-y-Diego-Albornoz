import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export default function BusMapView({
  markers = [],
  onSelectMarker,
  onMapPress,
}) {
  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={1}
        style={styles.touchArea}
        onPress={() => {
          if (onMapPress) onMapPress();
        }}
      >
        <Text style={styles.headerText}>
          Antofagasta · Mapa VoyBus ({markers.length} puntos)
        </Text>

        <View style={styles.markersWrap}>
          {(markers || []).map((marker, index) => {
            const isBus = marker.type === 'bus';
            return (
              <TouchableOpacity
                key={String(marker.id ?? index)}
                style={[
                  styles.markerChip,
                  isBus ? styles.busChip : styles.stopChip,
                ]}
                onPress={() => {
                  if (onSelectMarker) {
                    onSelectMarker(marker);
                  }
                }}
              >
                <Text style={styles.markerText}>
                  {isBus ? 'BUS' : 'PARADERO'}: {marker.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: '#BAE6FD',
    zIndex: 1,
  },
  touchArea: {
    flex: 1,
    width: '100%',
    height: '100%',
    padding: 16,
  },
  headerText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 12,
  },
  markersWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  markerChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  busChip: {
    backgroundColor: '#1D4ED8',
  },
  stopChip: {
    backgroundColor: '#047857',
  },
  markerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
});