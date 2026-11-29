import L from 'leaflet';

let activeMapInstance = null;

export function destroyDetailMap() {
  if (activeMapInstance) {
    activeMapInstance.remove();
    activeMapInstance = null;
  }
}

export function mountDetailMap(containerEl, machine) {
  destroyDetailMap();
  if (!containerEl || !machine) return;

  const lat = typeof machine.lat === 'number' ? machine.lat : 49.0594;
  const lng = typeof machine.lng === 'number' ? machine.lng : 20.2952;
  const displayName = machine.exactName || machine.name || 'Stavebný stroj';

  containerEl.innerHTML = `
    <svg viewBox="0 0 360 280" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;" aria-hidden="true">
      <rect width="360" height="280" fill="#1C222D"/>
      <rect x="18" y="18" width="96" height="64" rx="12" fill="#23372C" opacity="0.65"/>
      <rect x="245" y="182" width="96" height="74" rx="12" fill="#23372C" opacity="0.65"/>
      <path d="M0 210 Q 110 182, 200 215 T 360 190" fill="none" stroke="#285E99" stroke-width="13" opacity="0.55"/>
      <path d="M0 68 L360 52" fill="none" stroke="#64748B" stroke-width="3.5" stroke-dasharray="8 5"/>
      <path d="M0 142 L360 130 M132 0 L158 280 M252 0 L226 280 M52 0 L78 280" fill="none" stroke="#334155" stroke-width="9" stroke-linecap="round"/>
      <path d="M0 142 L360 130" fill="none" stroke="#FFB800" stroke-width="2.5" opacity="0.45"/>
    </svg>
    <div id="leaflet-inner" style="position:absolute;inset:0;z-index:1;"></div>
  `;

  const mapTarget = containerEl.querySelector('#leaflet-inner');

  try {
    const map = L.map(mapTarget, {
      zoomControl: true,
      attributionControl: false,
      dragging: true,
      scrollWheelZoom: true,
    }).setView([lat, lng], 16);

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    });

    tileLayer.on('tileerror', () => {
      mapTarget.style.background = 'transparent';
    });

    tileLayer.addTo(map);

    const pinColor = machine.colorHex || '#FF5500';
    const pinHtml = `
      <div style="position:relative;width:48px;height:48px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;width:44px;height:44px;border-radius:50%;background:rgba(255,85,0,0.34);animation:pulseRing 1.8s infinite ease-in-out;"></span>
        <svg viewBox="0 0 38 46" width="40" height="46" style="position:relative;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.55));">
          <path d="M19 2C9.6 2 2 9.6 2 19c0 11.8 17 25 17 25s17-13.2 17-25C36 9.6 28.4 2 19 2z" fill="#FF5500" stroke="#FFFFFF" stroke-width="3"/>
          <circle cx="19" cy="18" r="7.5" fill="${escapeHtml(pinColor)}"/>
        </svg>
      </div>
    `;

    const icon = L.divIcon({
      className: 'custom-machine-pin',
      html: pinHtml,
      iconSize: [48, 48],
      iconAnchor: [24, 44],
      popupAnchor: [0, -40],
    });

    const marker = L.marker([lat, lng], { icon }).addTo(map);
    marker.bindPopup(
      `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-weight:800;font-size:13px;color:#14171c;line-height:1.35;">
        <div>${escapeHtml(displayName)}</div>
        <div style="color:#64748b;font-weight:700;font-size:12px;margin-top:2px;">📍 ${escapeHtml(
          machine.location || 'Poprad'
        )}</div>
      </div>`
    ).openPopup();

    setTimeout(() => {
      map.invalidateSize();
    }, 90);

    activeMapInstance = map;
  } catch {
    // Offline SVG map underlay remains visible
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
