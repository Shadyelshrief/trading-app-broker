/* Trading calculations and CSV validation for the local demo. */
const trading = (() => {
  const instruments = {
    DFM: {
      EMAAR: 'Emaar Properties', DEWA: 'Dubai Electricity & Water', DIB: 'Dubai Islamic Bank',
      SALIK: 'Salik Company', TALABAT: 'Talabat', EMIRATESNBD: 'Emirates NBD', DFM: 'Dubai Financial Market',
    },
    ADX: {
      FAB: 'First Abu Dhabi Bank', ADCB: 'Abu Dhabi Commercial Bank', IHC: 'International Holding Company',
      ADNOCDIST: 'ADNOC Distribution', ADNOCGAS: 'ADNOC Gas', ALDAR: 'Aldar Properties', EAND: 'e&',
    },
  };
  if (window.parent !== window) {
    for (const code of Object.keys(instruments)) delete instruments[code];
  }
  const maxQuantity = 1_000_000_000;
  const csvColumns = ['venue', 'symbol', 'quantity', 'price', 'buyer_account', 'seller_account'];

  function integer(value, min, max) {
    const text = String(value ?? '').trim();
    const number = Number(text);
    return /^\d+$/.test(text) && number >= min && number <= max ? number : null;
  }

  function priceInMills(value) {
    const text = String(value ?? '').trim();
    const price = Number(text);
    if (!/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(text) || price <= 0 || price > 100_000_000) return null;
    return Math.round(price * 1000);
  }

  function validateDeal(input) {
    const venue = String(input.venue ?? '').trim().toUpperCase();
    const symbol = String(input.symbol ?? '').trim().toUpperCase();
    const quantity = integer(input.quantity, 1, maxQuantity);
    const priceMills = priceInMills(input.price);
    const buyer = String(input.buyer ?? '').trim();
    const seller = String(input.seller ?? '').trim();
    const errors = [];
    if (!Object.hasOwn(instruments, venue)) errors.push('Select an available venue.');
    else if (!Object.hasOwn(instruments[venue], symbol)) errors.push('Select an instrument listed for this venue.');
    if (quantity === null) errors.push('Enter a whole-share quantity from 1 to 1,000,000,000.');
    if (priceMills === null) errors.push('Enter an AED price from 0.001 to 100,000,000 with up to three decimals.');
    if (!/^[^\s\p{C}]{1,64}$/u.test(buyer) || !/^[^\s\p{C}]{1,64}$/u.test(seller)) {
      errors.push('Provide two account IDs of up to 64 characters without spaces.');
    } else if (buyer.toUpperCase() === seller.toUpperCase()) {
      errors.push('Buyer and seller must be different accounts.');
    }
    return { deal: { venue, symbol, quantity, priceMills, buyer, seller }, errors };
  }

  function readCsv(source) {
    const input = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const rows = [];
    const fields = [];
    let field = '';
    let quoted = false;
    let afterQuote = false;
    let line = 1;
    let rowLine = 1;

    function endField() {
      fields.push(field);
      field = '';
      afterQuote = false;
    }

    function endRow() {
      endField();
      if (fields.some(value => value.trim())) rows.push({ line: rowLine, fields: fields.splice(0) });
      fields.length = 0;
      if (rows.length > 501) throw new Error('Upload up to 500 deals per file.');
    }

    for (let i = 0; i < input.length; i++) {
      const char = input[i];
      if (quoted) {
        if (char === '"' && input[i + 1] === '"') {
          field += '"';
          i++;
        } else if (char === '"') {
          quoted = false;
          afterQuote = true;
        } else {
          field += char;
          if (char === '\n') line++;
        }
      } else if (char === ',') {
        endField();
      } else if (char === '\n') {
        endRow();
        rowLine = ++line;
      } else if (char === '"' && !field.trim() && !afterQuote) {
        field = '';
        quoted = true;
      } else if (char === '"' || (afterQuote && !/\s/.test(char))) {
        throw new Error(`Invalid CSV quoting on row ${line}.`);
      } else if (!afterQuote) {
        field += char;
      }
    }
    if (quoted) throw new Error(`Unclosed quoted field on row ${rowLine}.`);
    endRow();
    return rows;
  }

  function parseDeals(source) {
    const [header, ...rows] = readCsv(source);
    if (!header) throw new Error('The CSV is empty.');
    const columns = header.fields.map(value => value.trim().toLowerCase());
    const missing = csvColumns.filter(column => !columns.includes(column));
    if (missing.length) throw new Error(`Missing columns: ${missing.join(', ')}. Use the CSV template to check the format.`);
    if (new Set(columns).size !== columns.length) throw new Error('Each CSV column must have a unique header.');
    if (!rows.length) throw new Error('Add at least one deal row to the CSV.');
    const indexes = csvColumns.map(column => columns.indexOf(column));
    return rows.map(({ line, fields }) => {
      const [venue, symbol, quantity, price, buyer, seller] = indexes.map(index => fields[index]);
      const result = validateDeal({ venue, symbol, quantity, price, buyer, seller });
      if (fields.length !== columns.length) result.errors.unshift('Column count differs from the header.');
      return { line, ...result };
    });
  }

  function distribute(quantity, weights) {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const exact = weights.map(weight => quantity * (weight / total));
    const allocations = exact.map(Math.floor);
    const remainder = quantity - allocations.reduce((sum, amount) => sum + amount, 0);
    const byFraction = exact.map((amount, index) => ({ index, fraction: amount - allocations[index] }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
    byFraction.slice(0, remainder).forEach(({ index }) => { allocations[index]++; });
    return allocations;
  }

  function calculateSchedule(params) {
    const { quantity, duration, interval, strategy, rate, marketVolume } = params;
    const count = Math.ceil(duration / interval);
    const windows = Array.from({ length: count }, (_, index) => {
      const start = index * interval;
      const end = Math.min(start + interval, duration);
      return { start, end, minutes: end - start };
    });
    const volumeWeights = windows.map(({ start, end, minutes }) => {
      // Integrate a U-shaped sample volume curve over this interval.
      const a = 2 * start / duration - 1;
      const b = 2 * end / duration - 1;
      return minutes * (0.6 + 2 * (a * a + a * b + b * b) / 3);
    });
    let remaining = quantity;
    if (strategy === 'POV') {
      const projected = distribute(marketVolume, volumeWeights);
      return windows.map((window, index) => {
        const volume = projected[index];
        const shares = Math.min(remaining, Math.floor(volume * Math.round(rate * 10) / 1000));
        remaining -= shares;
        return { ...window, shares, volume };
      });
    }
    const weights = strategy === 'VWAP' ? volumeWeights : windows.map(window => window.minutes);
    const allocations = distribute(quantity, weights);
    return windows.map((window, index) => ({ ...window, shares: allocations[index] }));
  }

  return { instruments, maxQuantity, integer, priceInMills, validateDeal, parseDeals, calculateSchedule, distribute };
})();
