const $ = id => document.getElementById(id);
if (new URLSearchParams(location.search).has('embedded')) document.body.classList.add('embedded');
const shellThemeKey = 'broker_shell_theme';
function applyShellTheme() {
  if (!document.body.classList.contains('embedded')) return;
  try {
    document.documentElement.dataset.theme = localStorage.getItem(shellThemeKey) === 'light' ? 'light' : 'dark';
  } catch {
    document.documentElement.dataset.theme = 'dark';
  }
}
applyShellTheme();
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const integerFormat = new Intl.NumberFormat('en-AE');
const priceFormat = new Intl.NumberFormat('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const number = value => integerFormat.format(value);
const price = mills => mills === null ? '–' : `AED ${priceFormat.format(mills / 1000)}`;
const sum = values => values.reduce((total, value) => total + value, 0);

function grossValue(deal) {
  const cents = (BigInt(deal.quantity) * BigInt(deal.priceMills) + 5n) / 10n;
  return `${number(cents / 100n)}.${String(cents % 100n).padStart(2, '0')}`;
}

const storageKey = 'kcommand-local-trading-v1';
const initialState = {
  nextDeal: 1044,
  nextOrder: 2001,
  nextSplit: 3001,
  deals: [
    { id: 'ND-1043', venue: 'DFM', symbol: 'DEWA', quantity: 12000, priceMills: 2570, buyer: 'INST-1001', seller: 'INST-2004', source: 'Manual' },
    { id: 'ND-1042', venue: 'ADX', symbol: 'FAB', quantity: 8000, priceMills: 14650, buyer: 'INST-2007', seller: 'INST-1012', source: 'CSV' },
    { id: 'ND-1041', venue: 'DFM', symbol: 'SALIK', quantity: 20000, priceMills: 5280, buyer: 'INST-1008', seller: 'INST-2011', source: 'Manual' },
  ],
  orders: [],
  splits: [],
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && ['deals', 'orders', 'splits'].every(key => Array.isArray(saved[key])) &&
        ['nextDeal', 'nextOrder', 'nextSplit'].every(key => Number.isSafeInteger(saved[key]))) return saved;
  } catch {
    // The demo also works with storage disabled.
  }
  return null;
}

let state = loadState() ?? structuredClone(initialState);
let memoryOnly = false;
let toastTimer;
const expanded = { deals: false, algo: false, split: false };

function notify(message, warning = false) {
  clearTimeout(toastTimer);
  $('notifications').innerHTML = `<div class="toast ${warning ? 'warning' : ''}">${icon(warning ? 'info' : 'check')}${escapeHtml(message)}</div>`;
  toastTimer = setTimeout(() => { $('notifications').textContent = ''; }, 4500);
}

function recordChange(change) {
  const draft = structuredClone((memoryOnly ? null : loadState()) ?? state);
  const result = change(draft);
  try {
    localStorage.setItem(storageKey, JSON.stringify(draft));
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  state = draft;
  renderActivity();
  return result;
}

function confirmSaved(message) {
  notify(memoryOnly ? `${message} Browser storage is unavailable. Saved for this session.` : message, memoryOnly);
}

function showError(id, message = '') {
  $(id).textContent = message;
  $(id).hidden = !message;
}

const pages = { deals: 'Negotiated deals', institutional: 'Institutional trading', splitting: 'Order splitting' };
function renderPage() {
  const hash = location.hash.slice(1);
  const page = Object.hasOwn(pages, hash) ? hash : 'deals';
  for (const key of Object.keys(pages)) {
    $(`page-${key}`).hidden = key !== page;
    const navLink = document.querySelector(`[data-nav="${key}"]`);
    if (key === page) navLink.setAttribute('aria-current', 'page');
    else navLink.removeAttribute('aria-current');
  }
  $('current-page').textContent = pages[page];
  document.title = `${pages[page]} | KCommand`;
}

function switchDealTab(selected, focus = false) {
  for (const tab of ['manual', 'upload']) {
    const active = tab === selected;
    $(`tab-${tab}`).setAttribute('aria-selected', active);
    $(`tab-${tab}`).tabIndex = active ? 0 : -1;
    $(`panel-${tab}`).hidden = !active;
  }
  if (focus) $(`tab-${selected}`).focus();
}

const dealTabs = document.querySelector('[role="tablist"]');
dealTabs.addEventListener('click', event => {
  const tab = event.target.closest('[role="tab"]');
  if (tab) switchDealTab(tab.id.slice(4));
});
dealTabs.addEventListener('keydown', event => {
  const selected = { ArrowLeft: 'manual', ArrowRight: 'upload', Home: 'manual', End: 'upload' }[event.key];
  if (!selected) return;
  event.preventDefault();
  const next = (event.key === 'ArrowLeft' || event.key === 'ArrowRight') && event.target.id === `tab-${selected}`
    ? (selected === 'manual' ? 'upload' : 'manual') : selected;
  switchDealTab(next, true);
});

function setInstruments(form, selected) {
  const venue = form.elements.venue.value;
  const available = trading.instruments[venue] ?? {};
  const options = Object.entries(available);
  const instrument = form.elements.symbol;
  const keep = selected ?? instrument.value;
  instrument.replaceChildren(...(options.length
    ? options.map(([symbol, name]) => new Option(`${symbol} · ${name}`, symbol))
    : [new Option(venue ? 'No instruments available' : 'Select a venue', '')]));
  if (Object.hasOwn(available, keep)) instrument.value = keep;
}

function applyReferenceLookups({ markets, assetsByMarket }) {
  if (!Array.isArray(markets) || !assetsByMarket || typeof assetsByMarket !== 'object') return;
  for (const code of Object.keys(trading.instruments)) delete trading.instruments[code];
  const validMarkets = markets.filter(market => typeof market?.code === 'string' && market.code);
  for (const market of validMarkets) {
    const assets = Array.isArray(assetsByMarket[market.code]) ? assetsByMarket[market.code] : [];
    trading.instruments[market.code] = Object.fromEntries(assets
      .filter(asset => typeof asset?.symbol === 'string' && asset.symbol)
      .map(asset => [asset.symbol, String(asset.name ?? asset.symbol)]));
  }
  document.querySelectorAll('[data-venue]').forEach(select => {
    const selected = select.value;
    select.replaceChildren(...(validMarkets.length
      ? validMarkets.map(market => new Option(`${market.code} · ${market.label || market.code}`, market.code))
      : [new Option('No venues available', '')]));
    if (validMarkets.some(market => market.code === selected)) select.value = selected;
    setInstruments(select.form);
  });
  document.querySelector('.venues').textContent = validMarkets.map(market => market.code).join(' · ');
  renderDealPreview();
  renderAlgorithm();
  renderSplit();
}

window.addEventListener('message', event => {
  if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== 'advanced-trading-lookups') return;
  applyReferenceLookups(event.data);
});

function values(form, names) {
  return Object.fromEntries(names.map(name => [name, form.elements[name].value]));
}

function readDeal() {
  return trading.validateDeal(values($('deal-form'), ['venue', 'symbol', 'quantity', 'price', 'buyer', 'seller']));
}

function renderDealPreview() {
  const { deal } = readDeal();
  $('deal-value').textContent = deal.quantity !== null && deal.priceMills !== null ? grossValue(deal) : '–';
  $('deal-instrument').textContent = `${deal.symbol} · ${deal.venue}`;
  $('deal-quantity').textContent = deal.quantity === null ? '–' : `${number(deal.quantity)} shares`;
  $('deal-price').textContent = price(deal.priceMills);
  $('deal-buyer').textContent = deal.buyer || '–';
  $('deal-seller').textContent = deal.seller || '–';
}

function bookDeals(deals, source) {
  return recordChange(draft => {
    const booked = deals.map(deal => ({ ...deal, id: `ND-${draft.nextDeal++}`, source, created: new Date().toISOString() }));
    draft.deals.unshift(...booked.slice().reverse());
    return booked;
  });
}

$('deal-form').addEventListener('input', event => {
  if (event.target.name === 'venue') setInstruments(event.currentTarget);
  showError('deal-error');
  renderDealPreview();
});
$('deal-form').addEventListener('submit', event => {
  event.preventDefault();
  const { deal, errors } = readDeal();
  showError('deal-error', errors.join(' '));
  if (errors.length) return;
  const submit = event.submitter;
  submit.disabled = true;
  const [booked] = bookDeals([deal], 'Manual');
  confirmSaved(`${booked.id} booked with matched buy and sell orders.`);
  setTimeout(() => { submit.disabled = false; }, 600);
});

let importRows = [];
let uploadGeneration = 0;
function resetUpload() {
  uploadGeneration++;
  importRows = [];
  $('csv-file').value = '';
  $('file-status').hidden = true;
  $('file-name').textContent = '';
  $('import-preview').hidden = true;
  $('import-rows').replaceChildren();
  $('book-import').disabled = true;
  showError('upload-error');
}

async function previewFile(file) {
  resetUpload();
  if (!file) return;
  const generation = uploadGeneration;
  $('file-status').hidden = false;
  $('file-name').textContent = file.name;
  try {
    if (!/\.csv$/i.test(file.name)) throw new Error('Choose a CSV file.');
    if (file.size > 1_000_000) throw new Error('Choose a CSV file of 1 MB or less.');
    const content = await file.text();
    if (generation !== uploadGeneration) return;
    importRows = trading.parseDeals(content);
    renderImport();
  } catch (error) {
    if (generation === uploadGeneration) showError('upload-error', error.message);
  }
}

function renderImport() {
  const invalid = importRows.filter(row => row.errors.length).length;
  const ready = importRows.length - invalid;
  $('import-preview').hidden = false;
  $('book-import').disabled = invalid > 0 || ready === 0;
  $('book-import').innerHTML = `Book ${ready} ${ready === 1 ? 'deal' : 'deals'}${icon('arrow')}`;
  $('import-summary').textContent = invalid
    ? `${ready} ready · ${invalid} need review. Correct the CSV and upload it again to book this batch.`
    : `${ready} ${ready === 1 ? 'deal' : 'deals'} ready to book.`;
  $('import-rows').innerHTML = importRows.map(({ line, deal, errors }) => `<tr>
    <td>${line}</td><td>${instrumentCell(deal)}</td><td>${escapeHtml(deal.buyer || '–')}</td><td>${escapeHtml(deal.seller || '–')}</td>
    <td class="numeric">${deal.quantity === null ? '–' : number(deal.quantity)}</td><td class="numeric">${price(deal.priceMills)}</td>
    <td class="${errors.length ? 'import-invalid' : ''}">${errors.length ? escapeHtml(errors.join(' ')) : '<span class="pill status">Ready</span>'}</td></tr>`).join('');
}

$('choose-file').addEventListener('click', () => $('csv-file').click());
$('csv-file').addEventListener('change', event => {
  if (event.target.files.length) previewFile(event.target.files[0]);
});
$('clear-file').addEventListener('click', () => {
  resetUpload();
  $('choose-file').focus();
});
const dropZone = $('drop-zone');
dropZone.addEventListener('dragover', event => {
  event.preventDefault();
  dropZone.classList.add('is-dragging');
});
dropZone.addEventListener('dragleave', event => {
  if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
});
dropZone.addEventListener('drop', event => {
  event.preventDefault();
  dropZone.classList.remove('is-dragging');
  if (event.dataTransfer.files.length === 1) previewFile(event.dataTransfer.files[0]);
  else {
    resetUpload();
    showError('upload-error', 'Drop one CSV file at a time.');
  }
});
$('book-import').addEventListener('click', () => {
  if (!importRows.length || importRows.some(row => row.errors.length)) return;
  const booked = bookDeals(importRows.map(row => row.deal), 'CSV');
  resetUpload();
  $('choose-file').focus();
  confirmSaved(`${booked.length} ${booked.length === 1 ? 'deal' : 'deals'} booked from CSV.`);
});

const strategyCaption = {
  TWAP: 'Allocates shares evenly over time.',
  VWAP: 'Models volume-weighted execution within your limits.',
  POV: 'Caps shares at a percentage of projected volume.',
};
const algoForm = $('algo-form');
const vwapFields = [
  'orderType', 'limitPrice', 'portfolio', 'startTime', 'endTime', 'maxParticipation', 'minParticipation',
  'urgency', 'profile', 'crossing', 'benchmarkCap', 'mustComplete', 'carry', 'sessions', 'clipSize', 'arrivalCap', 'discretion',
];

function showAlgorithmFields(selector, shown) {
  algoForm.querySelectorAll(selector).forEach(group => {
    group.hidden = !shown;
    group.querySelectorAll('input, select, button').forEach(field => { field.disabled = !shown; });
  });
}

function renderAlgorithmFields() {
  const { strategy, orderType, carry } = values(algoForm, ['strategy', 'orderType', 'carry']);
  showAlgorithmFields('[data-relative-time]', strategy !== 'VWAP');
  showAlgorithmFields('[data-pov]', strategy === 'POV');
  showAlgorithmFields('[data-vwap]', strategy === 'VWAP');
  showAlgorithmFields('[data-vwap-limit]', strategy === 'VWAP' && orderType === 'Limit');
  showAlgorithmFields('[data-vwap-carry]', strategy === 'VWAP' && carry === 'yes');
}

function readAlgorithm() {
  const raw = values(algoForm, ['strategy', 'venue', 'symbol', 'side', 'quantity', 'duration', 'interval', 'rate', 'marketVolume']);
  const order = {
    strategy: raw.strategy, venue: raw.venue, symbol: raw.symbol, side: raw.side,
    quantity: trading.integer(raw.quantity, 1, trading.maxQuantity),
  };
  if (!Object.hasOwn(trading.instruments, order.venue) || !Object.hasOwn(trading.instruments[order.venue], order.symbol)) {
    return { order, error: 'Select an available venue and instrument.' };
  }
  if (order.quantity === null) return { order, error: 'Enter a whole-share parent quantity.' };
  if (order.strategy === 'VWAP') {
    const { error, config } = vwap.validate(values(algoForm, vwapFields));
    return { order: { ...order, vwap: config }, error };
  }
  order.duration = trading.integer(raw.duration, 1, 1440);
  order.interval = trading.integer(raw.interval, 1, 1440);
  let error = '';
  if (!order.duration || !order.interval || order.interval > order.duration) error = 'Enter an interval of at least one minute and no longer than the duration.';
  else if (Math.ceil(order.duration / order.interval) > 120) error = 'Increase the interval or shorten the duration to use at most 120 intervals.';
  if (order.strategy === 'POV') {
    order.rate = Number(raw.rate);
    order.marketVolume = trading.integer(raw.marketVolume, 1, trading.maxQuantity);
    if (!error && (!/^(?:\d+(?:\.\d?)?|\.\d)$/.test(raw.rate) || order.rate < 0.1 || order.rate > 100 || !order.marketVolume)) {
      error = 'Enter a participation rate from 0.1% to 100% and a projected market volume in whole shares.';
    }
  }
  return { order, error };
}

function factsMarkup(entries) {
  return entries.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('');
}

function vwapWindow(config) {
  return `${vwap.clock(config.start)}–${vwap.clock(config.end)} UAE`;
}

function renderAlgorithm() {
  renderAlgorithmFields();
  const { order, error } = readAlgorithm();
  $('strategy-caption').textContent = strategyCaption[order.strategy];
  const preview = !error && order.vwap ? vwap.calculate(order) : null;
  const schedule = error ? [] : preview?.schedule ?? trading.calculateSchedule(order);
  const planned = sum(schedule.map(row => row.shares));
  const remaining = order.quantity - planned;
  $('execution-quantity').textContent = error ? '–' : number(planned);
  $('execution-slices').textContent = error ? '–' : number(schedule.length);
  $('execution-open').textContent = error ? '–' : number(remaining);
  $('schedule-button').disabled = Boolean(error);
  showError('algo-error', error);
  $('vwap-preview-facts').hidden = !preview;
  if (preview) {
    const facts = [
      ['Execution window', vwapWindow(order.vwap)],
      ['Max participation', `${order.vwap.maxParticipation}%`],
      ['Projected child clips', number(sum(schedule.map(row => row.clips)))],
    ];
    if (preview.limit !== null) facts.push(['Effective limit', price(preview.limit)]);
    if (order.vwap.sessions > 1) facts.push(['Sessions projected', `${schedule.at(-1).day} of ${order.vwap.sessions}`]);
    $('vwap-preview-facts').innerHTML = factsMarkup(facts);
  }
  const reason = preview?.stopped ? 'Arrival-price deviation stops further allocations.' : 'Projected liquidity and price limits leave a residual.';
  const notice = preview && remaining > 0 ? `${number(remaining)} shares are unallocated. ${reason}` : '';
  $('strategy-notice').textContent = notice;
  $('strategy-notice').hidden = !notice;
  const groupSize = Math.max(1, Math.ceil(schedule.length / 24));
  const groups = [];
  for (let i = 0; i < schedule.length; i += groupSize) {
    const group = schedule.slice(i, i + groupSize);
    const first = group[0];
    const last = group.at(-1);
    const label = order.vwap
      ? `Day ${first.day} ${vwap.clock(first.start)}–${last.day === first.day ? '' : `day ${last.day} `}${vwap.clock(last.end)}`
      : `+${first.start}–${last.end} min`;
    groups.push({ label, shares: sum(group.map(row => row.shares)) });
  }
  const max = Math.max(1, ...groups.map(row => row.shares));
  $('execution-chart').innerHTML = groups.map(({ label, shares }) =>
    `<span class="${shares ? '' : 'zero-bar'}" style="--bar-height:${shares / max * 96}%" title="${label} · ${number(shares)} shares"></span>`).join('');
  $('chart-caption').textContent = groupSize > 1 ? `Shares per group of up to ${groupSize} intervals` : 'Shares per interval';
  $('chart-caption').hidden = Boolean(error);
}

function showVwapSchedule(order) {
  const config = order.vwap;
  const { schedule, remaining, limit, arrival } = vwap.calculate(order);
  const yesNo = value => value ? 'Yes' : 'No';
  const percentOrDash = value => value === null ? '–' : `${value}%`;
  const facts = [
    ['Portfolio', config.portfolio], ['Order type', config.orderType], ['Execution window', vwapWindow(config)],
    ['Limit price', price(config.limitMills)], ['Effective limit', price(limit)], ['Limit discretion', `${config.discretion}%`],
    ['Max participation', `${config.maxParticipation}%`], ['Min participation target', `${config.minParticipation}%`],
    ['Volume profile', config.profile === 'Historical' ? 'Historical sample' : 'Simulated real-time'], ['Urgency', config.urgency],
    ['Allow crossing', yesNo(config.crossing)], ['Max adverse price vs VWAP', percentOrDash(config.benchmarkCap)],
    ['Must complete', yesNo(config.mustComplete)], ['Maximum sessions', config.sessions], ['Max child clip', `${number(config.clipSize)} shares`],
    ['Arrival price', price(arrival)], ['Max deviation from arrival', percentOrDash(config.arrivalCap)], ['Unallocated shares', number(remaining)],
  ];
  const rows = schedule.map(row => {
    const { day, start, end, volume, shares, crossShares, litShares, crossPrice, litPrice, benchmark, clips, note } = row;
    const fills = [litShares ? `Lit ${price(litPrice)}` : '', crossShares ? `Cross ${price(crossPrice)}` : ''].filter(Boolean);
    const participation = volume ? `${(shares / volume * 100).toFixed(2)}%` : '–';
    return `<tr><td>${day} · ${vwap.clock(start)}–${vwap.clock(end)}</td><td class="numeric">${number(volume)}</td>
      <td class="numeric">${number(shares)}</td><td class="numeric">${participation}</td><td class="numeric">${number(clips)}</td>
      <td class="numeric">${price(benchmark === null ? null : Math.round(benchmark))}</td><td>${fills.join(' · ') || '–'}</td><td>${note || '–'}</td></tr>`;
  });
  const title = order.id ? `${order.id} · VWAP schedule` : 'VWAP schedule';
  openDialog(title, `${order.symbol} · ${order.venue} · ${order.side} · ${number(order.quantity)} shares`,
    `<details class="schedule-settings"><summary>Order settings and limits</summary><dl class="facts">${factsMarkup(facts)}</dl></details>
     <p class="field-hint">Simulated market prices and volumes. Times are in UAE local time.</p>
     <div class="table-scroll"><table><thead><tr><th scope="col">Day / interval</th><th scope="col" class="numeric">Market shares</th>
       <th scope="col" class="numeric">Planned shares</th><th scope="col" class="numeric">Participation</th><th scope="col" class="numeric">Clips</th>
       <th scope="col" class="numeric">Session VWAP</th><th scope="col">Simulated price</th><th scope="col">Constraint</th>
     </tr></thead><tbody>${rows.join('')}</tbody></table></div>`, true);
}

function showSchedule(order) {
  if (order.vwap) {
    showVwapSchedule(order);
    return;
  }
  const schedule = trading.calculateSchedule(order);
  const participation = order.strategy === 'POV';
  const remaining = order.quantity - sum(schedule.map(row => row.shares));
  const rows = schedule.map(({ start, end, shares, volume }, i) => `<tr><td>${i + 1}</td><td>+${start} to +${end} min</td>${participation ? `<td class="numeric">${number(volume)}</td>` : ''}<td class="numeric">${number(shares)}</td></tr>`);
  const volumeColumn = participation ? '<th scope="col" class="numeric">Projected volume</th>' : '';
  const title = order.id ? `${order.id} · ${order.strategy} schedule` : `${order.strategy} schedule`;
  openDialog(title, `${order.symbol} · ${order.venue} · ${order.side} · ${number(order.quantity)} shares`,
    `<dl class="facts"><div><dt>Duration</dt><dd>${order.duration} min</dd></div><div><dt>Interval</dt><dd>${order.interval} min</dd></div>
      ${participation ? `<div><dt>Participation cap</dt><dd>${order.rate}%</dd></div>` : ''}<div><dt>Unallocated shares</dt><dd>${number(remaining)}</dd></div></dl>
     <div class="table-scroll"><table><thead><tr><th scope="col">Interval</th><th scope="col">From start</th>${volumeColumn}<th scope="col" class="numeric">Shares</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`);
}

algoForm.addEventListener('input', event => {
  if (event.target.name === 'venue') setInstruments(event.currentTarget);
  renderAlgorithm();
});
algoForm.addEventListener('submit', event => {
  event.preventDefault();
  const { order, error } = readAlgorithm();
  showError('algo-error', error);
  if (error) return;
  const submit = event.submitter;
  submit.disabled = true;
  const id = recordChange(draft => {
    const id = `IO-${draft.nextOrder++}`;
    draft.orders.unshift({ ...order, id, status: 'Queued', created: new Date().toISOString() });
    return id;
  });
  confirmSaved(`${id} queued with the ${order.strategy} strategy.`);
  setTimeout(() => { submit.disabled = false; }, 600);
});
$('schedule-button').addEventListener('click', () => {
  const { order, error } = readAlgorithm();
  if (!error) showSchedule(order);
});

$('load-vwap-example').addEventListener('click', () => {
  const fields = algoForm.elements;
  fields.venue.value = Object.hasOwn(trading.instruments, 'DFM') ? 'DFM' : Object.keys(trading.instruments)[0] ?? '';
  setInstruments(algoForm, 'EMAAR');
  const example = {
    side: 'BUY', quantity: '500000', orderType: 'Limit', portfolio: 'Fund A', limitPrice: '8.60',
    startTime: '10:00', endTime: '14:30', maxParticipation: '15', minParticipation: '', urgency: 'Medium',
    profile: 'Historical', crossing: 'no', benchmarkCap: '', mustComplete: 'yes', carry: 'no',
    sessions: '2', clipSize: '5000', arrivalCap: '', discretion: '',
  };
  for (const [name, value] of Object.entries(example)) fields[name].value = value;
  renderAlgorithm();
});

const splitForm = $('split-form');
const splitParent = $('split-parent');
let customQuantities = [];

function readSplit() {
  const raw = values(splitForm, ['parent', 'venue', 'symbol', 'side', 'quantity', 'method', 'count']);
  return {
    ...raw,
    quantity: trading.integer(raw.quantity, 1, trading.maxQuantity),
    count: trading.integer(raw.count, 2, 100),
  };
}

function selectParent(id = splitParent.value) {
  const parent = state.orders.find(order => order.id === id && order.status === 'Queued');
  splitParent.value = parent?.id ?? '';
  const fields = splitForm.elements;
  if (parent) {
    fields.venue.value = parent.venue;
    setInstruments(splitForm, parent.symbol);
    fields.side.value = parent.side;
    fields.quantity.value = parent.quantity;
  }
  for (const name of ['venue', 'symbol', 'quantity']) fields[name].disabled = Boolean(parent);
  Array.from(fields.side).forEach(option => { option.disabled = Boolean(parent); });
  customQuantities = [];
  renderSplit();
}

function calculateSplit(split) {
  if (split.quantity === null || split.count === null || split.count > split.quantity) return [];
  const equal = () => trading.distribute(split.quantity, Array(split.count).fill(1));
  if (split.method === 'equal') return equal();
  if (!customQuantities.length) customQuantities = equal().map(String);
  customQuantities = Array.from({ length: split.count }, (_, i) => customQuantities[i] ?? '');
  return customQuantities.map(value => trading.integer(value, 1, trading.maxQuantity));
}

function allocationPercent(shares, quantity) {
  return shares === null || !quantity ? '–' : `${(shares / quantity * 100).toFixed(2)}%`;
}

function renderSplitTotals(split, quantities) {
  const allocated = sum(quantities);
  const remaining = split.quantity === null ? null : split.quantity - allocated;
  const percent = split.quantity ? Math.min(100, Math.round(allocated / split.quantity * 100)) : 0;
  $('split-instrument').textContent = `${split.symbol} · ${split.venue} · ${split.side}`;
  $('split-quantity').textContent = split.quantity === null ? '–' : number(split.quantity);
  $('split-allocated').textContent = number(allocated);
  $('split-remaining').textContent = remaining === null ? '–' : number(remaining);
  $('split-progress').setAttribute('aria-valuenow', percent);
  $('split-progress').firstElementChild.style.width = `${percent}%`;
  let error = '';
  if (!Object.hasOwn(trading.instruments, split.venue) || !Object.hasOwn(trading.instruments[split.venue], split.symbol)) {
    error = 'Select an available venue and instrument.';
  } else if (!quantities.length) error = 'Enter a whole-share parent quantity and between 2 and 100 children, with at least one share per child.';
  else if (quantities.includes(null)) error = 'Enter a positive whole-share quantity for each child.';
  else if (remaining !== 0) error = remaining > 0 ? `${number(remaining)} shares remain to be allocated.` : `Reduce allocations by ${number(-remaining)} shares.`;
  showError('split-error', error);
  return error;
}

function renderSplit() {
  const split = readSplit();
  const quantities = calculateSplit(split);
  renderSplitTotals(split, quantities);
  $('allocation-rows').innerHTML = quantities.length ? quantities.map((shares, index) => {
    const quantityCell = split.method === 'custom'
      ? `<input type="number" inputmode="numeric" step="1" min="1" max="${trading.maxQuantity}" aria-label="Child ${index + 1} shares" data-child="${index}" value="${escapeHtml(customQuantities[index])}">`
      : number(shares);
    return `<tr><td>Child ${index + 1}</td><td class="numeric">${quantityCell}</td><td class="numeric" data-allocation-percent>${allocationPercent(shares, split.quantity)}</td></tr>`;
  }).join('') : '<tr><td class="empty-row" colspan="3">Enter a valid parent quantity and child count.</td></tr>';
}

splitForm.addEventListener('input', event => {
  const field = event.target;
  if (field.name === 'parent') {
    selectParent();
    return;
  }
  if (field.name === 'venue') setInstruments(splitForm);
  if (field.name === 'method') customQuantities = [];
  renderSplit();
});
$('allocation-rows').addEventListener('input', event => {
  const index = Number(event.target.dataset.child);
  if (!Number.isInteger(index)) return;
  customQuantities[index] = event.target.value;
  const split = readSplit();
  const quantities = calculateSplit(split);
  renderSplitTotals(split, quantities);
  event.target.closest('tr').querySelector('[data-allocation-percent]').textContent = allocationPercent(quantities[index], split.quantity);
});
splitForm.addEventListener('submit', event => {
  event.preventDefault();
  const split = readSplit();
  const quantities = calculateSplit(split);
  if (renderSplitTotals(split, quantities)) return;
  const result = recordChange(draft => {
    const parent = draft.orders.find(order => order.id === split.parent && order.status === 'Queued');
    if (split.parent && !parent) return null;
    const id = parent?.id ?? `SP-${draft.nextSplit++}`;
    const children = quantities.map((quantity, index) => ({ id: `${id}-${String(index + 1).padStart(2, '0')}`, quantity }));
    draft.splits.unshift({ ...split, id, children, created: new Date().toISOString() });
    if (parent) parent.status = 'Split';
    return { id, children };
  });
  if (!result) {
    showError('split-error', 'This parent order is already split. Choose another order.');
    return;
  }
  const submit = event.submitter;
  submit.disabled = true;
  confirmSaved(`${result.children.length} child orders created for ${result.id}.`);
  setTimeout(() => { submit.disabled = false; }, 600);
});

function instrumentCell(order) {
  return `<strong>${escapeHtml(order.symbol || '–')}</strong><span class="venue-tag">${escapeHtml(order.venue)}</span>`;
}

function sidePill(side) {
  return `<span class="pill ${side === 'BUY' ? 'buy' : 'sell'}">${escapeHtml(side)}</span>`;
}

function detailButton(type, id) {
  return `<button type="button" class="icon-button" data-detail="${type}" data-id="${escapeHtml(id)}" aria-label="View ${escapeHtml(id)} details">${icon('chevron')}</button>`;
}

function renderTable(key, entries, makeRow, columns, label, empty) {
  const limit = 5;
  const visible = expanded[key] ? entries : entries.slice(0, limit);
  $(`${key}-rows`).innerHTML = visible.length ? visible.map(makeRow).join('') : `<tr><td colspan="${columns}" class="empty-row">${empty}</td></tr>`;
  const more = $(`${key}-more`);
  more.hidden = entries.length <= limit;
  more.textContent = expanded[key] ? `Show recent ${label}` : `Show all ${number(entries.length)} ${label}`;
  more.setAttribute('aria-expanded', expanded[key]);
}

function renderActivity() {
  $('deal-count').textContent = `${number(state.deals.length)} ${state.deals.length === 1 ? 'deal' : 'deals'}`;
  $('algo-count').textContent = `${number(state.orders.length)} ${state.orders.length === 1 ? 'order' : 'orders'}`;
  $('split-count').textContent = `${number(state.splits.length)} ${state.splits.length === 1 ? 'split' : 'splits'}`;
  renderTable('deals', state.deals, item => `<tr><td><strong>${escapeHtml(item.id)}</strong></td><td>${instrumentCell(item)}</td>
    <td class="numeric">${number(item.quantity)}</td><td class="numeric">AED ${grossValue(item)}</td><td>${escapeHtml(item.source)}</td>
    <td><span class="pill status">Booked</span></td><td class="row-actions">${detailButton('deal', item.id)}</td></tr>`, 7, 'deals', 'No deals booked.');
  renderTable('algo', state.orders, item => `<tr><td><strong>${escapeHtml(item.id)}</strong></td><td>${instrumentCell(item)}</td>
    <td><span class="pill neutral">${escapeHtml(item.strategy)}</span></td><td>${sidePill(item.side)}</td><td class="numeric">${number(item.quantity)}</td>
    <td><span class="pill status ${item.status === 'Queued' ? 'queued' : ''}">${escapeHtml(item.status)}</span></td>
    <td class="row-actions">${item.status === 'Queued' ? `<button class="button secondary small" type="button" data-split-order="${escapeHtml(item.id)}">Split</button>` : ''}${detailButton('algo', item.id)}</td></tr>`, 7, 'orders', 'Queue an institutional order to see it here.');
  renderTable('split', state.splits, item => `<tr><td><strong>${escapeHtml(item.id)}</strong></td><td>${instrumentCell(item)}</td><td>${sidePill(item.side)}</td>
    <td class="numeric">${number(item.quantity)}</td><td class="numeric">${number(item.children.length)}</td><td>${item.method === 'equal' ? 'Equal size' : 'Custom quantities'}</td>
    <td class="row-actions">${detailButton('split', item.id)}</td></tr>`, 7, 'splits', 'Create child orders to see them here.');
  const previous = splitParent.value;
  const queued = state.orders.filter(order => order.status === 'Queued');
  splitParent.replaceChildren(new Option('New parent order', ''), ...queued.map(order =>
    new Option(`${order.id} · ${order.side} ${order.symbol} · ${number(order.quantity)} shares`, order.id)));
  if (previous && !queued.some(order => order.id === previous)) selectParent('');
  else splitParent.value = previous;
}

for (const key of Object.keys(expanded)) {
  $(`${key}-more`).addEventListener('click', () => {
    expanded[key] = !expanded[key];
    renderActivity();
  });
}

const dialog = $('detail-dialog');
function openDialog(title, description, content, wide = false) {
  $('detail-title').textContent = title;
  $('detail-description').textContent = description;
  $('detail-body').innerHTML = content;
  dialog.classList.toggle('wide', wide);
  dialog.showModal();
  dialog.scrollTop = 0;
}

$('close-dialog').addEventListener('click', () => dialog.close());
function dealDetails(deal) {
  const rows = [['BUY', deal.buyer], ['SELL', deal.seller]].map(([side, account], index) =>
    `<tr><td>${escapeHtml(deal.id)}-${index + 1}</td><td>${sidePill(side)}</td><td>${escapeHtml(account)}</td>
      <td class="numeric">${number(deal.quantity)}</td><td class="numeric">${price(deal.priceMills)}</td></tr>`);
  openDialog(deal.id, `${deal.symbol} · ${deal.venue} · ${deal.source} entry`,
    `<dl class="facts"><div><dt>Gross deal value</dt><dd>AED ${grossValue(deal)}</dd></div><div><dt>Status</dt><dd>Booked</dd></div></dl>
     <div class="table-scroll"><table><thead><tr><th scope="col">Order leg</th><th scope="col">Side</th><th scope="col">Account</th><th scope="col" class="numeric">Shares</th><th scope="col" class="numeric">Price</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`);
}

function splitDetails(split) {
  const rows = split.children.map(child => `<tr><td>${escapeHtml(child.id)}</td><td class="numeric">${number(child.quantity)}</td><td class="numeric">${allocationPercent(child.quantity, split.quantity)}</td></tr>`);
  openDialog(`${split.id} · Child orders`, `${split.symbol} · ${split.venue} · ${split.side} · ${number(split.quantity)} shares`,
    `<div class="table-scroll"><table><thead><tr><th scope="col">Child order</th><th scope="col" class="numeric">Shares</th><th scope="col" class="numeric">% of parent</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`);
}

const detailActions = {
  deal: { collection: 'deals', open: dealDetails },
  algo: { collection: 'orders', open: showSchedule },
  split: { collection: 'splits', open: splitDetails },
};

document.querySelector('main').addEventListener('click', event => {
  const detail = event.target.closest('button[data-detail]');
  const split = event.target.closest('button[data-split-order]');
  if (detail) {
    const action = detailActions[detail.dataset.detail];
    const entry = state[action.collection].find(item => item.id === detail.dataset.id);
    if (entry) action.open(entry);
  } else if (split) {
    selectParent(split.dataset.splitOrder);
    location.hash = 'splitting';
  }
});

window.addEventListener('hashchange', () => {
  renderPage();
  window.scrollTo(0, 0);
});
window.addEventListener('storage', event => {
  if (event.key === shellThemeKey) {
    applyShellTheme();
    return;
  }
  if (event.key !== storageKey || memoryOnly) return;
  state = loadState() ?? structuredClone(initialState);
  renderActivity();
});

document.querySelectorAll('[data-venue]').forEach(select => setInstruments(select.form));
renderPage();
renderDealPreview();
renderAlgorithm();
renderSplit();
renderActivity();
