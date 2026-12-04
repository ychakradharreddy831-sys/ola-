const $ = s => document.querySelector(s);
const form = $('#bookingForm'), notice = $('#notice'), fare = $('#fare');
const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const post = (url, body) => fetch(url, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body || {})});

/* ---------- login / sign-up ---------- */
let me = null, authMode = 'login';
const modal = $('#authModal'), authForm = $('#authForm'), authError = $('#authError');

function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === mode));
  $('#authNameWrap').hidden = mode === 'login'; $('#authName').required = mode === 'register';
  $('#authTitle').textContent = mode === 'login' ? 'Log in to book' : 'Create your account';
  $('#authSubmit').textContent = mode === 'login' ? 'Log in' : 'Create account';
  $('#authPass').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  authError.textContent = '';
}
function openAuth(mode = 'login') { setAuthMode(mode); modal.hidden = false; setTimeout(() => (mode === 'login' ? $('#authPhone') : $('#authName')).focus(), 50); }
function closeAuth() { modal.hidden = true; authForm.reset(); authError.textContent = ''; }
document.querySelectorAll('.tab').forEach(t => t.onclick = () => setAuthMode(t.dataset.tab));
$('#authClose').onclick = closeAuth;
modal.addEventListener('mousedown', e => { if (e.target === modal) closeAuth(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeAuth(); });

function renderAuth() {
  const box = $('#authBox');
  if (me) {
    box.innerHTML = `<span class="user-chip"><span class="avatar sm">${escapeHtml(me.name[0].toUpperCase())}</span>${escapeHtml(me.name.split(' ')[0])}</span><button type="button" class="outline" id="logoutBtn">Log out</button>`;
    $('#logoutBtn').onclick = logout;
    // booking uses the account's details
    form.elements.name.value = me.name; form.elements.phone.value = me.phone;
    form.elements.name.readOnly = form.elements.phone.readOnly = true;
  } else {
    box.innerHTML = '<button type="button" class="outline" id="openLogin">Log in</button>';
    $('#openLogin').onclick = () => openAuth('login');
    form.elements.name.readOnly = form.elements.phone.readOnly = false;
    form.elements.name.value = form.elements.phone.value = '';
  }
}

authForm.onsubmit = async e => {
  e.preventDefault(); authError.textContent = '';
  const btn = $('#authSubmit'); btn.disabled = true;
  try {
    const r = await post(authMode === 'login' ? '/login' : '/register', Object.fromEntries(new FormData(authForm)));
    const x = await r.json();
    if (!r.ok) { authError.textContent = x.error || 'Something went wrong.'; return; }
    me = x.user; closeAuth(); renderAuth(); notice.textContent = `Welcome, ${me.name}!`;
    loadRides(); resumeRide();
  } catch { authError.textContent = 'Could not reach the server. Try again.'; }
  finally { btn.disabled = false; }
};

async function logout() {
  await post('/logout');
  me = null; stopTracking(); trackedRide = null;
  try { localStorage.removeItem(ACTIVE_KEY); } catch {}
  ['pickup', 'dropoff'].forEach(clearPoint);
  FIELDS.pickup.input.value = FIELDS.dropoff.input.value = '';
  $('#newRide').hidden = true; showTracking(false); setActive('pickup');
  renderAuth(); loadRides(); notice.textContent = 'You have been logged out.';
}

/* ---------- cab selection ---------- */
document.querySelectorAll('.cab input').forEach(r => r.addEventListener('change', () => {
  document.querySelectorAll('.cab').forEach(c => c.classList.remove('selected'));
  r.closest('.cab').classList.add('selected');
  if (pts.pickup && pts.dropoff) getEstimate();
}));

/* ---------- map (Leaflet + OpenStreetMap) ---------- */
const FIELDS = {pickup: {input: $('#pickup'), wrap: $('#pickupWrap'), label: 'Pickup', cls: 'pin-pickup'},
                dropoff: {input: $('#dropoff'), wrap: $('#dropWrap'), label: 'Drop', cls: 'pin-drop'}};
const pts = {pickup: null, dropoff: null};
const markers = {};
let routeLine = null, routeKm = null, activeField = 'pickup', trackedRide = null;

const map = L.map('map', {zoomControl: true}).setView([13.0827, 80.2707], 12);   // Chennai
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

const dot = (cls, text) => L.divIcon({className: '', html: `<div class="map-dot ${cls}">${text || ''}</div>`, iconSize: [30, 30], iconAnchor: [15, 15]});

function setActive(field) {
  activeField = field;
  Object.entries(FIELDS).forEach(([k, f]) => f.wrap.classList.toggle('active', k === field));
  $('#mapHint').innerHTML = `Tap the map to set your <b>${field === 'pickup' ? 'pickup' : 'drop'}</b> location.`;
}
Object.entries(FIELDS).forEach(([k, f]) => f.input.addEventListener('focus', () => setActive(k)));
setActive('pickup');

function shortName(r) {
  const parts = (r.display_name || '').split(',').map(x => x.trim());
  return parts.slice(0, 3).join(', ') || `${(+r.lat).toFixed(4)}, ${(+r.lon).toFixed(4)}`;
}
async function reverse(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`);
    return shortName(await r.json());
  } catch { return `${lat.toFixed(4)}, ${lng.toFixed(4)}`; }
}

function setPoint(field, lat, lng, label, {fit = true} = {}) {
  pts[field] = {lat, lng};
  if (label) FIELDS[field].input.value = label;
  if (markers[field]) markers[field].setLatLng([lat, lng]);
  else {
    markers[field] = L.marker([lat, lng], {icon: dot(FIELDS[field].cls, field === 'pickup' ? 'A' : 'B'), draggable: !trackedRide}).addTo(map);
    markers[field].on('dragend', async e => {
      const p = e.target.getLatLng();
      setPoint(field, p.lat, p.lng, await reverse(p.lat, p.lng), {fit: false});
    });
  }
  if (fit && !(pts.pickup && pts.dropoff)) map.setView([lat, lng], Math.max(map.getZoom(), 15));
  updateRoute();
}
function clearPoint(field) {
  pts[field] = null;
  if (markers[field]) { map.removeLayer(markers[field]); delete markers[field]; }
  clearRoute();
}
function clearRoute() {
  if (routeLine) { map.removeLayer(routeLine); routeLine = null; }
  routeKm = null; $('#routeInfo').hidden = true; fare.textContent = '₹ —';
}

map.on('click', async e => {
  if (trackedRide) return;
  const f = activeField;
  setPoint(f, e.latlng.lat, e.latlng.lng, 'Locating…', {fit: false});
  const name = await reverse(e.latlng.lat, e.latlng.lng);
  FIELDS[f].input.value = name;
  if (f === 'pickup' && !pts.dropoff) { setActive('dropoff'); }
});

$('#useLocation').onclick = () => {
  if (!navigator.geolocation) { notice.textContent = 'Your browser does not support location access.'; return; }
  const btn = $('#useLocation'); btn.textContent = '📍 Locating…';
  navigator.geolocation.getCurrentPosition(async pos => {
    const {latitude: lat, longitude: lng} = pos.coords;
    setPoint('pickup', lat, lng, 'Locating…');
    FIELDS.pickup.input.value = await reverse(lat, lng);
    btn.textContent = '📍 Use my current location';
    setActive('dropoff'); FIELDS.dropoff.input.focus();
  }, () => {
    btn.textContent = '📍 Use my current location';
    notice.textContent = 'Could not get your location. Allow location access, or search / tap the map instead.';
  }, {enableHighAccuracy: true, timeout: 10000});
};

/* ---------- place search (OpenStreetMap Nominatim) ---------- */
async function geocode(q, limit = 5) {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${limit}&countrycodes=in&q=${encodeURIComponent(q)}`);
  return r.json();
}
Object.entries(FIELDS).forEach(([field, f]) => {
  const box = f.wrap.querySelector('.suggest'); let timer;
  f.input.addEventListener('input', () => {
    if (pts[field]) clearPoint(field);
    clearTimeout(timer);
    const q = f.input.value.trim();
    if (q.length < 3) { box.hidden = true; return; }
    timer = setTimeout(async () => {               // debounce: Nominatim allows ~1 request/second
      try {
        const res = await geocode(q);
        box.innerHTML = res.length ? res.map((r, i) => `<button type="button" data-i="${i}">${escapeHtml(shortName(r))}<small>${escapeHtml(r.display_name)}</small></button>`).join('')
                                   : '<p>No places found</p>';
        box.hidden = false;
        box.onmousedown = e => {
          const b = e.target.closest('button'); if (!b) return;
          e.preventDefault();
          const r = res[+b.dataset.i];
          setPoint(field, +r.lat, +r.lon, shortName(r)); box.hidden = true;
          if (field === 'pickup' && !pts.dropoff) { setActive('dropoff'); f.input.blur(); FIELDS.dropoff.input.focus(); }
        };
      } catch { box.hidden = true; }
    }, 600);
  });
  f.input.addEventListener('blur', () => setTimeout(() => box.hidden = true, 150));
});

/* ---------- route + fare ---------- */
let routeToken = 0;
async function updateRoute() {
  if (!(pts.pickup && pts.dropoff)) return;
  const token = ++routeToken, a = pts.pickup, b = pts.dropoff;
  let coords = [[a.lat, a.lng], [b.lat, b.lng]], km = null, mins = null;
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`);
    const j = await r.json();
    if (j.routes && j.routes[0]) {
      coords = j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
      km = j.routes[0].distance / 1000; mins = Math.round(j.routes[0].duration / 60);
    }
  } catch { /* fall back to a straight line */ }
  if (token !== routeToken || !(pts.pickup && pts.dropoff)) return;
  if (routeLine) map.removeLayer(routeLine);
  routeLine = L.polyline(coords, {color: '#4f7a24', weight: 5, opacity: .85, dashArray: km ? null : '8 8'}).addTo(map);
  map.fitBounds(routeLine.getBounds(), {padding: [40, 40]});
  routeKm = km;
  const info = $('#routeInfo');
  info.hidden = false;
  info.innerHTML = km ? `🛣️ <b>${km.toFixed(1)} km</b> · about <b>${mins} min</b>` : '🛣️ Straight-line route shown (road route unavailable)';
  getEstimate();
}

function payload() {
  const d = Object.fromEntries(new FormData(form));
  if (pts.pickup) { d.pickup_lat = pts.pickup.lat; d.pickup_lng = pts.pickup.lng; }
  if (pts.dropoff) { d.drop_lat = pts.dropoff.lat; d.drop_lng = pts.dropoff.lng; }
  if (routeKm) d.distance_km = routeKm;
  return d;
}
async function getEstimate() {
  const r = await post('/estimate', payload()); const x = await r.json();
  fare.textContent = '₹ ' + x.fare;
}
$('#estimate').onclick = async () => {
  if (!FIELDS.pickup.input.value || !FIELDS.dropoff.input.value) { notice.textContent = 'Enter pickup and drop locations first.'; return; }
  notice.textContent = '';
  if (!(await resolveTyped())) return;
  if (!routeKm) await updateRoute(); else getEstimate();
};

// If someone typed a place but didn't pick a suggestion, look it up for them.
async function resolveTyped() {
  for (const field of ['pickup', 'dropoff']) {
    if (pts[field]) continue;
    const q = FIELDS[field].input.value.trim(); if (!q) continue;
    try {
      const res = await geocode(q, 1);
      if (!res.length) throw 0;
      setPoint(field, +res[0].lat, +res[0].lon, shortName(res[0]));
    } catch {
      notice.textContent = `Couldn't find the ${FIELDS[field].label.toLowerCase()} location. Pick a suggestion or tap the map.`;
      return false;
    }
  }
  return true;
}

/* ---------- booking + "waiting for captain" ---------- */
let pollTimer = null, moveTimer = null, captainMarker = null;
const ACTIVE_KEY = 'activeRideId';

form.onsubmit = async e => {
  e.preventDefault();
  if (!me) { notice.textContent = 'Please log in or create an account to book.'; openAuth('login'); return; }
  const btn = form.querySelector('button.primary'); btn.disabled = true; notice.textContent = '';
  try {
    if (!(await resolveTyped())) return;
    const r = await post('/book', payload()); const x = await r.json();
    if (r.status === 401) { me = null; renderAuth(); openAuth('login'); notice.textContent = 'Your session expired. Please log in again.'; return; }
    if (!r.ok) { notice.textContent = x.error; return; }
    try { localStorage.setItem(ACTIVE_KEY, x.id); } catch {}
    const ride = await (await fetch('/ride/' + x.id)).json();
    startTracking(ride);
    loadRides();
  } finally { btn.disabled = false; }
};

function showTracking(on) {
  form.hidden = on; $('#tracking').hidden = !on; $('.section-heading .demo').textContent = on ? 'LIVE RIDE' : 'DEMO BOOKING';
  Object.values(markers).forEach(m => on ? m.dragging.disable() : m.dragging.enable());
  if (on) $('#tracking').scrollIntoView({behavior: 'smooth', block: 'center'});
}

function startTracking(ride) {
  stopTracking();
  trackedRide = ride.id;
  if (ride.pickup_lat != null && !pts.pickup) setPoint('pickup', ride.pickup_lat, ride.pickup_lng, ride.pickup, {fit: false});
  if (ride.drop_lat != null && !pts.dropoff) setPoint('dropoff', ride.drop_lat, ride.drop_lng, ride.dropoff, {fit: false});
  $('#trackId').textContent = ride.id;
  $('#sumPickup').textContent = ride.pickup; $('#sumDrop').textContent = ride.dropoff;
  $('#sumFare').textContent = '₹ ' + Number(ride.fare).toFixed(2); $('#sumCab').textContent = ride.cab;
  showTracking(true);
  renderRide(ride);
  pollTimer = setInterval(async () => {
    try { renderRide(await (await fetch('/ride/' + trackedRide)).json()); } catch {}
  }, 3000);
}

function renderRide(r) {
  if (r.id !== trackedRide) return;
  const radar = $('#radar'), cancel = $('#cancelRide'), card = $('#captainCard');
  if (r.status === 'Waiting for Captain') {
    $('#trackTitle').textContent = 'Waiting for captain'; $('#trackTitle').classList.add('dots');
    $('#trackSub').textContent = 'Looking for a captain near your pickup point. This usually takes under a minute.';
    radar.className = 'radar searching'; card.hidden = true; cancel.hidden = false;
  } else if (r.status === 'Captain Assigned') {
    $('#trackTitle').classList.remove('dots');
    radar.className = 'radar found'; card.hidden = false; cancel.hidden = false;
    $('#capName').textContent = r.captain; $('#capCar').textContent = `${r.cab} · ${r.plate}`;
    $('#capAvatar').textContent = (r.captain || '?')[0]; $('#capOtp').textContent = r.otp;
    $('#trackTitle').textContent = 'Captain is on the way';
    $('#trackSub').textContent = `${r.captain} accepted your ride. Share the OTP with your captain when they arrive.`;
    if (!moveTimer && !captainMarker) animateCaptain(r);
  } else if (r.status === 'Cancelled') {
    $('#trackTitle').classList.remove('dots');
    stopTracking(false);
    radar.className = 'radar'; card.hidden = true; cancel.hidden = true; $('#newRide').hidden = false;
    $('#trackTitle').textContent = 'Ride cancelled'; $('#trackSub').textContent = 'Your booking was cancelled. You can book another ride anytime.';
    try { localStorage.removeItem(ACTIVE_KEY); } catch {}
    loadRides();
  }
  if (r.status === 'Captain Assigned') loadRides();
}

// Demo only: a captain marker drives from ~2 km away to the pickup point.
function animateCaptain(r) {
  const p = pts.pickup; if (!p) return;
  const from = {lat: p.lat + 0.014, lng: p.lng - 0.012}, TOTAL = 40000, t0 = Date.now();
  captainMarker = L.marker([from.lat, from.lng], {icon: dot('pin-captain', '🚕'), zIndexOffset: 500}).addTo(map);
  map.fitBounds(L.latLngBounds([from.lat, from.lng], [p.lat, p.lng]).extend(pts.dropoff ? [pts.dropoff.lat, pts.dropoff.lng] : [p.lat, p.lng]), {padding: [40, 40]});
  moveTimer = setInterval(() => {
    const t = Math.min(1, (Date.now() - t0) / TOTAL);
    captainMarker.setLatLng([from.lat + (p.lat - from.lat) * t, from.lng + (p.lng - from.lng) * t]);
    if (t >= 1) {
      clearInterval(moveTimer); moveTimer = null;
      $('#trackTitle').textContent = 'Your captain has arrived';
      $('#trackSub').textContent = `Tell ${r.captain} your OTP ${r.otp} to start the trip.`;
    } else {
      $('#trackSub').textContent = `${r.captain} arrives in about ${Math.max(1, Math.ceil((1 - t) * 4))} min. Share OTP ${r.otp} when they arrive.`;
    }
  }, 500);
}

function stopTracking(clearId = true) {
  clearInterval(pollTimer); clearInterval(moveTimer); pollTimer = moveTimer = null;
  if (captainMarker) { map.removeLayer(captainMarker); captainMarker = null; }
}

$('#cancelRide').onclick = async () => {
  if (!trackedRide || !confirm('Cancel this ride?')) return;
  await post(`/ride/${trackedRide}/cancel`);
  renderRide(await (await fetch('/ride/' + trackedRide)).json());
};

$('#newRide').onclick = () => {
  trackedRide = null; $('#newRide').hidden = true;
  ['pickup', 'dropoff'].forEach(clearPoint);
  form.reset(); FIELDS.pickup.input.value = FIELDS.dropoff.input.value = '';
  document.querySelectorAll('.cab').forEach(c => c.classList.toggle('selected', c.querySelector('input').checked));
  notice.textContent = ''; showTracking(false); setActive('pickup'); renderAuth();
};

/* ---------- ride history ---------- */
async function loadRides() {
  const el = $('#rides');
  if (!me) { el.innerHTML = '<p>Log in to see your ride history. <a href="#" id="histLogin">Log in</a></p>'; $('#histLogin').onclick = e => { e.preventDefault(); openAuth('login'); }; return; }
  const r = await fetch('/rides'); if (!r.ok) return;
  const rows = await r.json();
  el.innerHTML = rows.length ? rows.map(x => `<div class="ride"><div><b>#${x.id} · ${escapeHtml(x.pickup)} → ${escapeHtml(x.dropoff)}</b><small>${escapeHtml(x.cab)} · ${escapeHtml(x.created)}</small></div><b>₹ ${Number(x.fare).toFixed(2)} <small class="status ${escapeHtml(String(x.status).replace(/\s+/g, '-').toLowerCase())}">${escapeHtml(x.status)}</small></b></div>`).join('')
                           : '<p>No bookings yet. Your demo rides will appear here.</p>';
}

// Resume the live-ride screen if the page is refreshed mid-booking.
async function resumeRide() {
  try {
    const id = localStorage.getItem(ACTIVE_KEY); if (!id || !me) return;
    const r = await fetch('/ride/' + id); if (!r.ok) return localStorage.removeItem(ACTIVE_KEY);
    const ride = await r.json();
    if (ride.status === 'Cancelled') return localStorage.removeItem(ACTIVE_KEY);
    startTracking(ride);
  } catch {}
}

// Start-up: find out who is logged in, then load their data.
(async () => {
  try { me = (await (await fetch('/me')).json()).user; } catch { me = null; }
  renderAuth(); loadRides(); resumeRide();
})();

/* ---------- assistant ---------- */
$('#chatform').onsubmit = async e => {
  e.preventDefault();
  const input = $('#question'), q = input.value, log = $('#chatlog');
  log.innerHTML += `<p><b>You:</b> ${escapeHtml(q)}</p>`;
  const r = await post('/assistant', {message: q}), x = await r.json();
  log.innerHTML += `<p class="bot">${escapeHtml(x.reply)}</p>`;
  input.value = ''; log.scrollTop = log.scrollHeight;
};
