import { analyze, assets, crossesThreshold, hoursPerYear, isFresh, jupiter, mints, pacifica, phoenix, velocity, venues } from './model.mjs';

const $ = id => document.getElementById(id);
const dollar = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
const sign = (n, digits) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;
const bps = n => n === null ? '—' : `${sign(n * 10000, 2)} bp`;
const cost = n => `${sign(n * 100, 5)}%`;
const annual = n => `${sign(n * hoursPerYear * 100, 2)}%`;
const tone = n => n < 0 ? 'receive' : n > 0 ? 'pay' : '';
const quotes = new Map();
const errors = new Set();
const types = { Phoenix: 'Live funding', Pacifica: 'Next funding estimate', Velocity: 'Settled funding', Jupiter: 'Borrow fee' };
const exchange = 'https://perps-api.jup.ag/v2';
let active = 'SOL';
let busy = false;
let checked = null;
let connected = false;
let alert = null;
let phoenixRender = 0;

async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function store(venue, rows, scope = assets) {
  for (const asset of scope) {
    const key = `${asset}/${venue}`;
    const row = rows.find(m => m.asset === asset);
    if (row) {
      quotes.set(key, row);
      errors.delete(key);
    } else {
      errors.add(key);
    }
  }
}

async function load(venue, scope, fetchRows) {
  try {
    store(venue, await fetchRows(), scope);
  } catch {
    store(venue, [], scope);
  }
}

function connectPhoenix() {
  const socket = new WebSocket('wss://perp-api.phoenix.trade/v1/ws');
  const timeout = setTimeout(() => socket.close(), 8000);
  socket.addEventListener('open', () => socket.send(JSON.stringify({
    type: 'subscribe', subscription: { channel: 'marketStatsV2', symbols: assets },
  })));
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.channel !== 'marketStatsV2') return;
    const rows = phoenix(message);
    if (!rows.length) return;
    clearTimeout(timeout);
    connected = true;
    for (const m of rows) store('Phoenix', [m], [m.asset]);
    if (Date.now() - phoenixRender >= 1500) {
      phoenixRender = Date.now();
      render();
    }
  });
  socket.addEventListener('error', () => socket.close());
  socket.addEventListener('close', () => {
    clearTimeout(timeout);
    connected = false;
    store('Phoenix', []);
    render();
    setTimeout(connectPhoenix, 15_000);
  });
}

async function refresh() {
  if (busy) return;
  busy = true;
  $('refresh').disabled = true;
  $('updated').textContent = 'Refreshing feeds…';
  const velocityMarkets = json('/api/velocity');
  await Promise.all([
    load('Pacifica', assets, async () => pacifica(await json('https://api.pacifica.fi/api/v1/info/prices'))),
    ...assets.flatMap(asset => {
      const mint = mints[asset];
      return [
        load('Velocity', [asset], async () => {
          const [marketData, rateData] = await Promise.all([velocityMarkets, json(`/api/velocity/${asset.toLowerCase()}`)]);
          const m = velocity(asset, marketData.markets?.find(m => m.symbol === `${asset}-PERP`), rateData.records?.[0], Date.now());
          return m ? [m] : [];
        }),
        load('Jupiter', [asset], async () => {
          const [pool, stats] = await Promise.all([json(`${exchange}/pool-info?mint=${mint}`), json(`${exchange}/market-stats?mint=${mint}`)]);
          const m = jupiter(asset, pool, stats, Date.now());
          return m ? [m] : [];
        }),
      ];
    }),
  ]);
  checked = Date.now();
  busy = false;
  $('refresh').disabled = false;
  render();
}

function filtered(asset, now) {
  return venues.flatMap(venue => {
    const key = `${asset}/${venue}`;
    const m = quotes.get(key);
    return m && isFresh(m, now) && !errors.has(key) ? [m] : [];
  });
}

function displaySide(side, m) {
  $(`best-${side}`).textContent = m?.venue ?? '—';
  $(`${side}-rate`).textContent = m ? `${cost(m[`${side}Cost`])} /h  ·  ${annual(m[`${side}Cost`])} annualized cost` : 'Waiting for a fresh quote';
}

function displayRow(venue, now) {
  const key = `${active}/${venue}`;
  const m = quotes.get(key);
  const stale = errors.has(key) || (m && !isFresh(m, now));
  const label = `<th scope="row">${venue}<small>${types[venue]}</small></th>`;
  if (!m) return `<tr>${label}<td colspan="7" class="muted">${stale ? 'Feed unavailable' : 'Connecting…'}</td></tr>`;
  const status = stale ? 'Stale' : 'Fresh';
  const age = Math.max(0, Math.floor((now - m.rateTime) / 60000));
  return `<tr class="${stale ? 'stale' : ''}">${label}
    <td class="${tone(m.longCost)}">${cost(m.longCost)}</td><td class="${tone(m.shortCost)}">${cost(m.shortCost)}</td>
    <td>${m.mark === null ? '—' : dollar.format(m.mark)}</td><td>${m.oracle === null ? '—' : dollar.format(m.oracle)}</td>
    <td>${bps(m.basis)}</td><td>${m.oi === null ? '—' : compact.format(m.oi)}</td>
    <td><span class="badge ${stale ? 'old' : ''}">${status}</span><small>${age < 1 ? '<1m' : `${age}m`} old</small></td></tr>`;
}

function render() {
  const now = Date.now();
  const fresh = filtered(active, now);
  const { long, short, pair, basisSpread } = analyze(fresh);
  $('coverage').textContent = `${fresh.length} / ${venues.length}`;
  $('updated').textContent = busy ? 'Refreshing feeds…' : checked ? `Checked ${new Date(checked).toLocaleTimeString()} · Phoenix ${connected ? 'connected' : 'offline'}` : 'Connecting to feeds…';
  $('matrix').textContent = `${active}-PERP`;
  displaySide('long', long);
  displaySide('short', short);
  $('pair-rate').textContent = pair ? `${annual(pair.carry)}` : '—';
  $('pair-route').textContent = pair ? `Long ${pair.long.venue}  /  Short ${pair.short.venue} · annualized` : 'Two fresh venues required';
  $('basis-spread').textContent = bps(basisSpread);
  $('quotes').innerHTML = venues.map(v => displayRow(v, now)).join('');
  checkAlert(now);
}

function checkAlert(now) {
  if (!alert) return;
  const pair = analyze(filtered(alert.asset, now)).pair;
  if (!pair) return;
  const value = pair.carry * hoursPerYear * 100;
  if (crossesThreshold(alert.previous, value, alert.threshold)) {
    const body = `${annual(pair.carry)} annualized · Long ${pair.long.venue}, short ${pair.short.venue}`;
    notify(alert, body);
  }
  alert.previous = value;
}

async function notify(watch, body) {
  const title = `${watch.asset} carry reached ${watch.threshold}%`;
  const options = { body, tag: `carry-${watch.asset}` };
  try {
    try {
      const notification = new Notification(title, options);
      notification.onclick = () => window.focus();
    } catch {
      await Promise.race([
        (async () => {
          await navigator.serviceWorker.register('/sw.js');
          const registration = await navigator.serviceWorker.ready;
          if (alert === watch) await registration.showNotification(title, options);
        })(),
        new Promise((_, reject) => setTimeout(reject, 5000)),
      ]);
    }
    if (alert === watch) $('alert-status').textContent = `Alert sent: ${body}`;
  } catch {
    if (alert === watch) $('alert-status').textContent = 'Could not send the notification. Check browser permissions.';
  }
}

document.querySelectorAll('[data-asset]').forEach(button => button.addEventListener('click', () => {
  active = button.dataset.asset;
  document.querySelectorAll('[data-asset]').forEach(tab => tab.setAttribute('aria-pressed', tab.dataset.asset === active));
  render();
}));
$('refresh').addEventListener('click', refresh);
$('alert-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (alert) {
    alert = null;
    $('alert-button').textContent = 'Arm alert';
    $('alert-status').textContent = 'No alert armed.';
    return;
  }
  if (!('Notification' in window)) {
    $('alert-status').textContent = 'This browser does not support alerts on this page.';
    return;
  }
  const asset = active;
  const threshold = $('threshold').valueAsNumber;
  $('alert-button').disabled = true;
  try {
    if (Notification.permission !== 'granted') $('alert-status').textContent = 'Allow notifications in your browser to arm this alert.';
    if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
      $('alert-status').textContent = 'Notifications are blocked. Allow them in your browser settings.';
      return;
    }
    alert = { asset, threshold, previous: null };
    $('alert-button').textContent = 'Disarm';
    $('alert-status').textContent = `Watching ${asset} at ${threshold}% annualized.`;
    checkAlert(Date.now());
  } catch {
    $('alert-status').textContent = 'Unable to start browser alerts.';
  } finally {
    $('alert-button').disabled = false;
  }
});

connectPhoenix();
refresh();
setInterval(refresh, 60_000);
