import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

export default function LeafletMapView({
  latitude = -23.6509,
  longitude = -70.3975,
  zoom = 13,
  markers = [],
  onMarkerPress,
  style,
}) {
  const html = useMemo(() => {
    const safeMarkers = JSON.stringify(
      (markers || []).map((m) => ({
        id: String(m.id ?? ''),
        latitude: Number(m.latitude),
        longitude: Number(m.longitude),
        title: String(m.title ?? ''),
        description: String(m.description ?? ''),
        color: String(m.color ?? '#0077B6'),
      }))
    );

    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      background: #e5e7eb;
    }
    .bus-pin {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 3px solid #ffffff;
      box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const map = L.map('map').setView([${Number(latitude)}, ${Number(longitude)}], ${Number(zoom)});

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    const points = ${safeMarkers};
    const bounds = [];

    points.forEach((pt) => {
      if (!Number.isFinite(pt.latitude) || !Number.isFinite(pt.longitude)) return;

      const icon = L.divIcon({
        className: '',
        html: '<div class="bus-pin" style="background:' + (pt.color || '#0077B6') + ';"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });

      const marker = L.marker([pt.latitude, pt.longitude], { icon }).addTo(map);
      const popupText = pt.description ? '<b>' + pt.title + '</b><br/>' + pt.description : '<b>' + pt.title + '</b>';
      marker.bindPopup(popupText);

      marker.on('click', () => {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ id: pt.id }));
        }
      });

      bounds.push([pt.latitude, pt.longitude]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }
  </script>
</body>
</html>`;
  }, [latitude, longitude, zoom, markers]);

  const handleMessage = (event) => {
    if (!onMarkerPress) return;
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      const found = (markers || []).find((m) => String(m.id) === String(payload.id));
      if (found) {
        onMarkerPress(found);
      }
    } catch (e) {
      // Ignora mensajes no JSON
    }
  };

  return (
    <View style={[styles.container, style]}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});