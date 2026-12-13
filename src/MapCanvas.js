import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

const encode = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

export function MapCanvas({ opportunities, selectedId, route, originCoordinates, originLabel, onSelect, onReady, language }) {
  const html = useMemo(() => {
    const markers = opportunities.map((item) => ({
      id: item.id,
      coordinates: item.coordinates,
      title: item.title[language] || item.title.ru,
      selected: item.id === selectedId,
      color: item.format === 'tour' ? '#5736E8' : item.format === 'workday' ? '#9A7BFF' : item.format === 'task' ? '#FCB83D' : '#34A77A',
    }));
    const routePayload = route ? { points: route.points, approximate: route.approximate } : null;
    const initialCenter = route?.points?.[0] || originCoordinates || [43.29458, 68.25685];
    const originMarker = originCoordinates ? { coordinates: originCoordinates, title: originLabel } : null;

    return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/><style>*{box-sizing:border-box}html,body,#map{height:100%;width:100%;margin:0;background:#edf0f5;font-family:system-ui,sans-serif}.leaflet-container{background:#eef1f7}.leaflet-control-attribution{font-size:9px!important;background:rgba(255,255,255,.88)!important}.pulse{border:3px solid #fff;border-radius:50%;box-shadow:0 2px 12px #30276666}.route{filter:drop-shadow(0 1px 1px #fff)}</style><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script></head><body><div id="map"></div><script>
      const points=${encode(markers)};const route=${encode(routePayload)};const center=${encode(initialCenter)};const origin=${encode(originMarker)};
      if(!window.L){document.body.innerHTML='<div style="padding:24px;color:#4f4b62">Map library unavailable</div>';}else{
        const map=L.map('map',{zoomControl:false}).setView(center,14);
        L.control.zoom({position:'topright'}).addTo(map);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);
        points.forEach(function(p){const marker=L.circleMarker(p.coordinates,{radius:p.selected?10:8,color:'#ffffff',weight:3,fillColor:p.color,fillOpacity:1}).addTo(map);marker.bindTooltip(p.title,{direction:'top',offset:[0,-8]});marker.on('click',()=>window.ReactNativeWebView.postMessage(JSON.stringify({type:'select',id:p.id})));});
        if(origin&&!route){L.circleMarker(origin.coordinates,{radius:9,color:'#ffffff',weight:3,fillColor:'#278bd1',fillOpacity:1}).bindTooltip(origin.title).addTo(map);}
        if(route&&route.points&&route.points.length>1){L.polyline(route.points,{color:'#ffffff',weight:10,opacity:.95,lineCap:'round'}).addTo(map);L.polyline(route.points,{color:'#5939e7',weight:6,opacity:.98,dashArray:route.approximate?'8 10':null,lineCap:'round'}).addTo(map);L.circleMarker(route.points[0],{radius:8,color:'#fff',weight:3,fillColor:'#2eae77',fillOpacity:1}).addTo(map);L.circleMarker(route.points[route.points.length-1],{radius:8,color:'#fff',weight:3,fillColor:'#5736e8',fillOpacity:1}).addTo(map);map.fitBounds(L.latLngBounds(route.points),{padding:[35,35]});}
        setTimeout(()=>{map.invalidateSize();window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'}));},200);
      }
    </script></body></html>`;
  }, [opportunities, selectedId, route, originCoordinates, originLabel, language]);

  return (
    <View style={{ height: 306, borderRadius: 24, overflow: 'hidden', backgroundColor: '#eef1f7' }}>
      <WebView
        source={{ html, baseUrl: 'https://github.com/sanzhar09-spy/bagdar-app' }}
        originWhitelist={['https://*', 'http://*', 'file://*', 'about:blank']}
        javaScriptEnabled
        domStorageEnabled
        userAgent="Bagdar/1.0 (Android; https://github.com/sanzhar09-spy/bagdar-app)"
        onMessage={(event) => {
          try {
            const payload = JSON.parse(event.nativeEvent.data);
            if (payload.type === 'select') onSelect(payload.id);
            if (payload.type === 'ready' && onReady) onReady();
          } catch {
            // Ignore malformed messages from an unavailable external map script.
          }
        }}
        renderError={() => <MapFallback language={language} />}
        renderLoading={() => <MapFallback language={language} loading />}
        style={{ backgroundColor: '#eef1f7' }}
        setSupportMultipleWindows={false}
      />
    </View>
  );
}

function MapFallback({ language, loading = false }) {
  return (
    <View style={{ flex: 1, minHeight: 306, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eef1f7', padding: 18 }}>
      <Text style={{ color: '#635e73', textAlign: 'center', fontSize: 14, lineHeight: 21 }}>
        {loading
          ? (language === 'kk' ? 'Карта жүктеліп жатыр…' : 'Загружаем карту…')
          : (language === 'kk' ? 'Карта ашылмады. Тізім мен жуық бағыт қолжетімді.' : 'Карта недоступна. Список и примерный маршрут остаются доступны.')}
      </Text>
    </View>
  );
}
