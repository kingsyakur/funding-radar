export const assets = ['SOL', 'BTC', 'ETH'];
export const mints = {
  SOL: 'So11111111111111111111111111111111111111112',
  BTC: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh',
  ETH: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
};
export const venues = ['Phoenix', 'Pacifica', 'Velocity', 'Jupiter'];
export const hoursPerYear = 365 * 24;

function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function row(venue, asset, { longCost, shortCost, mark, oracle, oi, time, rateTime = time }) {
  if (!assets.includes(asset) || longCost === null || shortCost === null || !time || !rateTime) return null;
  return {
    venue, asset, longCost, shortCost, mark, oracle, time, rateTime,
    basis: mark > 0 && oracle > 0 ? mark / oracle - 1 : null,
    oi: oi >= 0 && oi !== null && oracle > 0 ? oi * oracle : null,
  };
}

export function phoenix(payload) {
  return (payload.stats ?? []).flatMap((m) => {
    const rate = number(m.currentFundingRate);
    return row('Phoenix', m.symbol, {
      longCost: rate, shortCost: rate === null ? null : -rate,
      mark: number(m.markPrice), oracle: number(m.oraclePrice),
      oi: number(m.openInterest), time: number(m.timestamp) * 1000,
    }) ?? [];
  });
}

export function pacifica(payload) {
  return (payload.data ?? []).flatMap((m) => {
    const rate = number(m.next_funding);
    const twoSidedBaseOI = number(m.open_interest);
    return row('Pacifica', m.symbol, {
      longCost: rate, shortCost: rate === null ? null : -rate,
      mark: number(m.mark), oracle: number(m.oracle),
      oi: twoSidedBaseOI === null ? null : twoSidedBaseOI / 2, time: number(m.timestamp),
    }) ?? [];
  });
}

export function velocity(asset, market, funding, time) {
  if (!market || !funding || market.status !== 'active') return null;
  const rfLong = number(funding.fundingRateLong);
  const rfShort = number(funding.fundingRateShort);
  const twap = number(funding.oraclePriceTwap);
  const longOI = number(market.openInterest?.long);
  const shortOI = number(market.openInterest?.short);
  return row('Velocity', asset, {
    longCost: twap > 0 && rfLong !== null ? rfLong / twap : null,
    shortCost: twap > 0 && rfShort !== null ? -rfShort / twap : null,
    mark: number(market.markPrice), oracle: number(market.oraclePrice),
    oi: longOI !== null && shortOI !== null ? (Math.abs(longOI) + Math.abs(shortOI)) / 2 : null,
    time, rateTime: number(funding.ts) * 1000,
  });
}

export function jupiter(asset, pool, stats, time) {
  const long = number(pool.longBorrowRatePercent);
  const short = number(pool.shortBorrowRatePercent);
  return row('Jupiter', asset, {
    longCost: long === null ? null : long / 100,
    shortCost: short === null ? null : short / 100,
    mark: null, oracle: number(stats.price), oi: null, time,
  });
}

export function isFresh(m, now) {
  return now - m.time < 180_000 && now - m.rateTime < (m.venue === 'Velocity' ? 5_400_000 : 180_000);
}

export function analyze(rows) {
  const long = rows.reduce((best, m) => !best || m.longCost < best.longCost ? m : best, null);
  const short = rows.reduce((best, m) => !best || m.shortCost < best.shortCost ? m : best, null);
  let pair = null;
  for (const l of rows) {
    for (const s of rows) {
      if (l.venue === s.venue) continue;
      const carry = -l.longCost - s.shortCost;
      if (!pair || carry > pair.carry) pair = { long: l, short: s, carry };
    }
  }
  const bases = rows.flatMap(m => m.basis === null ? [] : [m.basis]);
  const basisSpread = bases.length > 1 ? Math.max(...bases) - Math.min(...bases) : null;
  return { long, short, pair, basisSpread };
}

export function crossesThreshold(previous, current, threshold) {
  return Number.isFinite(current) && current >= threshold && (previous === null || previous < threshold);
}
