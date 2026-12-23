/* Deterministic VWAP preview for the standalone demo. */
const vwap = (() => {
  const sessionOpen = 10 * 60;
  const sessionClose = 15 * 60;
  const preClose = 14 * 60 + 45;
  const tradeAtLast = 14 * 60 + 55;
  const previewInterval = 15;
  const samplePrices = {
    EMAAR: 8500, DEWA: 2500, DIB: 6000, SALIK: 4000, TALABAT: 1250, EMIRATESNBD: 24000, DFM: 1500,
    FAB: 14250, ADCB: 10500, IHC: 400000, ADNOCDIST: 3550, ADNOCGAS: 3200, ALDAR: 7500, EAND: 16500,
  };

  function clock(minutes) {
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }

  function sessionMinute(text, fallback) {
    if (text === '') return fallback;
    const match = /^(\d{2}):([0-5]\d)$/.exec(text);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  }

  function percent(value, fallback = null) {
    if (!value) return fallback;
    const number = Number(value);
    return /^(?:\d+(?:\.\d?)?|\.\d)$/.test(value) && number >= 0 && number <= 100 ? number : NaN;
  }

  function validate(settings) {
    const limitOrder = settings.orderType === 'Limit';
    const start = sessionMinute(settings.startTime, sessionOpen);
    const end = sessionMinute(settings.endTime, sessionClose);
    const maxParticipation = percent(settings.maxParticipation);
    const minParticipation = percent(settings.minParticipation, 0);
    const limitMills = limitOrder ? trading.priceInMills(settings.limitPrice) : null;
    const benchmarkCap = percent(settings.benchmarkCap);
    const arrivalCap = percent(settings.arrivalCap);
    const discretion = limitOrder ? percent(settings.discretion, 0) : 0;
    const portfolio = settings.portfolio.trim();
    const clipSize = trading.integer(settings.clipSize, 1, trading.maxQuantity);
    const sessions = settings.carry === 'yes' ? trading.integer(settings.sessions, 2, 5) : 1;

    let error = '';
    if (!portfolio || portfolio.length > 64) error = 'Enter an account or portfolio of up to 64 characters.';
    else if (limitOrder && !limitMills) error = 'Enter a valid AED limit price with up to three decimals.';
    else if (start === null || end === null || start < sessionOpen || end > sessionClose || start >= end) {
      error = 'Set an end time after the start time within 10:00–15:00 UAE time.';
    } else if (!maxParticipation || Number.isNaN(minParticipation) || minParticipation > maxParticipation) {
      error = 'Enter a maximum participation above 0% and at most 100%. The minimum must be between 0% and the maximum.';
    } else if ([benchmarkCap, arrivalCap, discretion].some(Number.isNaN)) {
      error = 'Enter price percentages between 0% and 100%, with up to one decimal place.';
    } else if (!clipSize) error = 'Enter a positive whole-share maximum child clip size.';
    else if (!sessions) error = 'Select 2 to 5 sessions for a multi-day order.';

    return { error, config: {
      orderType: settings.orderType, portfolio, currency: 'AED', start, end, limitMills, maxParticipation, minParticipation,
      urgency: settings.urgency, profile: settings.profile, crossing: settings.crossing === 'yes', benchmarkCap,
      mustComplete: settings.mustComplete === 'yes', sessions, clipSize, arrivalCap, discretion,
    } };
  }

  function effectiveLimit(config, side) {
    if (config.limitMills === null) return null;
    const offset = Math.floor(config.limitMills * Math.round(config.discretion * 10) / 1000);
    return config.limitMills + (side === 'BUY' ? offset : -offset);
  }

  function sampleInterval(symbol, day, start, end, profile) {
    const reference = samplePrices[symbol] ?? 9000;
    const realTime = profile === 'Real-time';
    let volume = 0;
    let value = 0;
    let arrival = null;
    for (let minute = start; minute < end; minute++) {
      if (minute >= preClose && minute < tradeAtLast) continue;
      const elapsed = Math.min(minute, preClose) - sessionOpen;
      const progress = elapsed / (preClose - sessionOpen);
      const uShape = 0.63 + 1.15 * (2 * progress - 1) ** 2;
      const pulse = realTime ? 0.82 + 0.42 * Math.sin((elapsed + day * 13) / 21) ** 2 : 1;
      const minuteVolume = Math.round((minute >= tradeAtLast ? 6000 : 18000) * uShape * pulse);
      const mid = Math.round(reference * (1 + 0.013 * Math.sin(elapsed / 41) - 0.007 * Math.sin(elapsed / 17) + (day - 1) * 0.002));
      arrival ??= mid;
      volume += minuteVolume;
      value += minuteVolume * mid;
    }
    return { start, end, day, volume, value, arrival, mid: volume ? Math.round(value / volume) : null };
  }

  function calculate(order) {
    const config = order.vwap;
    const schedule = [];
    const buy = order.side === 'BUY';
    const limit = effectiveLimit(config, order.side);
    const urgency = { Low: -0.35, Medium: 0, High: 0.65 }[config.urgency];
    const maxRate = Math.round(config.maxParticipation * 10);
    const minRate = Math.round(config.minParticipation * 10);
    let remaining = order.quantity;
    let arrival = null;
    let stopped = false;

    for (let day = 1; day <= config.sessions; day++) {
      const intervals = [];
      for (let start = config.start; start < config.end;) {
        const phaseEnd = start < preClose ? preClose : start < tradeAtLast ? tradeAtLast : sessionClose;
        const end = Math.min(start + previewInterval, phaseEnd, config.end);
        intervals.push(sampleInterval(order.symbol, day, start, end, config.profile));
        start = end;
      }
      const weights = intervals.map(({ start, volume }) => volume * (1 + urgency * (1 - (start - config.start) / (config.end - config.start))));
      const targets = intervals.some(row => row.volume) ? trading.distribute(remaining, weights) : intervals.map(() => 0);
      let target = 0;
      let allocated = 0;
      let marketShares = 0;
      let marketValue = 0;
      for (const [index, interval] of intervals.entries()) {
        const { volume, value, mid } = interval;
        arrival ??= interval.arrival;
        marketShares += volume;
        marketValue += value;
        target += targets[index];
        const benchmark = marketShares ? marketValue / marketShares : null;
        const cap = Math.floor(volume * maxRate / 1000);
        if (remaining && volume && config.arrivalCap !== null && Math.abs(mid - arrival) * 100 > arrival * config.arrivalCap) stopped = true;
        const benchmarkLimit = config.benchmarkCap === null || benchmark === null ? null
          : benchmark * (1 + (buy ? 1 : -1) * config.benchmarkCap / 100);
        const priceAllowed = quote => [limit, benchmarkLimit].every(bound => bound === null || (buy ? quote <= bound : quote >= bound));
        const atClosingPrice = interval.start >= tradeAtLast;
        const litPrice = mid + (atClosingPrice ? 0 : buy ? 5 : -5);
        const crossPrice = mid;
        const litAllowed = priceAllowed(litPrice);
        const crossCapacity = config.crossing && interval.start < preClose && priceAllowed(crossPrice) ? Math.floor(volume / 10) : 0;
        const urgent = config.mustComplete && interval.end >= config.start + (config.end - config.start) * 0.8;
        const targetShares = Math.max(0, target - allocated, Math.floor(volume * minRate / 1000));
        const demand = Math.min(remaining, cap, urgent ? cap : targetShares);
        const crossShares = stopped ? 0 : Math.min(demand, crossCapacity);
        const litShares = stopped || !litAllowed ? 0 : demand - crossShares;
        const shares = crossShares + litShares;
        const clips = Math.ceil(crossShares / config.clipSize) + Math.ceil(litShares / config.clipSize);
        let note = '';
        if (!volume) note = 'Closing auction';
        else if (stopped && remaining) note = 'Stopped at arrival deviation';
        else if (!litAllowed && demand > crossShares) note = 'Price limit';
        else if (remaining > cap && (urgent || targetShares > cap)) note = 'Participation cap';
        schedule.push({ ...interval, shares, crossShares, litShares, crossPrice, litPrice, clips, benchmark, note });
        allocated += shares;
        remaining -= shares;
      }
      if (!remaining || stopped) break;
    }
    return { schedule, remaining, limit, stopped, arrival };
  }

  return { clock, validate, calculate };
})();
