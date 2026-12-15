import React, { useEffect, useMemo, useRef } from 'react';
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
  const webViewRef = useRef(null);
  const isMapReadyRef = useRef(false);

  const normalizedMarkers = useMemo(() => {
    return (markers || [])
      .map((m) => ({
        id: String(m.id ?? ''),
        latitude: Number(m.latitude),
        longitude: Number(m.longitude),
        title: String(m.title ?? ''),
        description: String(m.description ?? ''),
        color: String(m.color ?? '#0077B6'),
      }))
      .filter(
        (m) => Number.isFinite(m.latitude) && Number.isFinite(m.longitude)
      );
  }, [markers]);

  const latestMarkersRef = useRef(normalizedMarkers);
  latestMarkersRef.current = normalizedMarkers;

  // HTML inicial estático: el WebView se carga una sola vez y no pierde el zoom ni el centro del usuario
  const initialHtml = useMemo(() => {
    const initialLat = Number.isFinite(Number(latitude))
      ? Number(latitude)
      : -23.6509;
    const initialLng = Number.isFinite(Number(longitude))
      ? Number(longitude)
      : -70.3975;
    const initialZoom = Number.isFinite(Number(zoom)) ? Number(zoom) : 13;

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
    const map = L.map('map').setView([${initialLat}, ${initialLng}], ${initialZoom});

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    const markersById = {};
    const animationsById = {};
    let hasFittedInitialBounds = false;

    function animateMarkerTo(id, marker, targetLat, targetLng, durationMs = 1500) {
      if (animationsById[id]) {
        cancelAnimationFrame(animationsById[id]);
      }

      const startLatLng = marker.getLatLng();
      const startLat = startLatLng.lat;
      const startLng = startLatLng.lng;

      if (
        Math.abs(targetLat - startLat) < 0.000001 &&
        Math.abs(targetLng - startLng) < 0.000001
      ) {
        marker.setLatLng([targetLat, targetLng]);
        return;
      }

      const startTime = performance.now();

      function step(now) {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - progress, 2);

        const nextLat = startLat + (targetLat - startLat) * eased;
        const nextLng = startLng + (targetLng - startLng) * eased;
        marker.setLatLng([nextLat, nextLng]);

        if (progress < 1) {
          animationsById[id] = requestAnimationFrame(step);
        } else {
          delete animationsById[id];
        }
      }

      animationsById[id] = requestAnimationFrame(step);
    }

    window.updateMarkers = function(points) {
      if (!Array.isArray(points)) return;

      const activeIds = new Set();
      const bounds = [];

      points.forEach((pt) => {
        if (!Number.isFinite(pt.latitude) || !Number.isFinite(pt.longitude)) return;
        activeIds.add(pt.id);
        bounds.push([pt.latitude, pt.longitude]);

        const popupText = pt.description
          ? '<b>' + pt.title + '</b><br/>' + pt.description
          : '<b>' + pt.title + '</b>';

        if (markersById[pt.id]) {
          animateMarkerTo(pt.id, markersById[pt.id], pt.latitude, pt.longitude, 1500);
          if (markersById[pt.id].getPopup()) {
            markersById[pt.id].setPopupContent(popupText);
          }
        } else {
          const icon = L.divIcon({
            className: '',
            html: '<div class="bus-pin" style="background:' + (pt.color || '#0077B6') + ';"></div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9]
          });

          const marker = L.marker([pt.latitude, pt.longitude], { icon }).addTo(map);
          marker.bindPopup(popupText);

          marker.on('click', () => {
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ id: pt.id }));
            }
          });

          markersById[pt.id] = marker;
        }
      });

      // Elimina marcadores que ya no estén activos
      Object.keys(markersById).forEach((id) => {
        if (!activeIds.has(id)) {
          if (animationsById[id]) {
            cancelAnimationFrame(animationsById[id]);
            delete animationsById[id];
          }
          map.removeLayer(markersById[id]);
          delete markersById[id];
        }
      });

      // Encuadra automáticamente solo la primera vez que llegan varios puntos
      if (!hasFittedInitialBounds && bounds.length > 1) {
        hasFittedInitialBounds = true;
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
      }
    };
  </script>
</body>
</html>`;
  }, []);

  const syncMarkersToWebView = (points) => {
    if (!webViewRef.current || !isMapReadyRef.current) return;
    const serialized = JSON.stringify(points || []);
    const js = `if (window.updateMarkers) { window.updateMarkers(${serialized}); } true;`;
    webViewRef.current.injectJavaScript(js);
  };

  useEffect(() => {
    syncMarkersToWebView(normalizedMarkers);
  }, [normalizedMarkers]);

  const handleLoadEnd = () => {
    isMapReadyRef.current = true;
    syncMarkersToWebView(latestMarkersRef.current);
  };

  const handleMessage = (event) => {
    if (!onMarkerPress) return;
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      const found = (markers || []).find(
        (m) => String(m.id) === String(payload.id)
      );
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
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: initialHtml }}
        onLoadEnd={handleLoadEnd}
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