import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, crossesThreshold, isFresh, jupiter, pacifica, phoenix, velocity } from './public/model.mjs';

const now = 1796319392000;
const a = pacifica({ data: [{ symbol: 'SOL', timestamp: now, funding: '-0.0001', next_funding: '0.0000125', mark: 99, oracle: 100, open_interest: 2 }] })[0];
const b = phoenix({ stats: [{ symbol: 'SOL', timestamp: now / 1000, currentFundingRate: 0.00004, markPrice: 101, oraclePrice: 100, openInterest: 5 }] })[0];

test('funding convention, OI and basis are consistent across order books', () => {
  assert.equal(a.longCost, 0.0000125);
  assert.equal(b.shortCost, -0.00004);
  assert.equal(a.oi, 100);
  assert.equal(b.oi, 500);
  assert.ok(Math.abs(analyze([a, b]).basisSpread - 0.02) < 1e-12);
});

test('Pacifica ranks using estimated next funding, not the previous settlement', () => {
  assert.equal(analyze([a, b]).pair.long, a);
  assert.equal(analyze([a, b]).pair.short, b);
  assert.equal(a.shortCost, -0.0000125);
  assert.deepEqual(pacifica({ data: [{ symbol: 'SOL', timestamp: now, funding: '0.0000125' }] }), []);
});

test('Pacifica halves combined base OI before converting it to USD', () => {
  const oi = open_interest => pacifica({ data: [{ symbol: 'BTC', timestamp: now, next_funding: '0', oracle: '50000', open_interest }] })[0].oi;
  assert.equal(oi('3.5'), 87500);
  assert.equal(oi('0'), 0);
  assert.equal(oi(''), null);
});

test('Jupiter percentage fees cost both sides and missing basis stays missing', () => {
  const j = jupiter('SOL', { longBorrowRatePercent: '0.001', shortBorrowRatePercent: '0.002' }, { price: '100' }, now);
  assert.equal(j.longCost, 0.00001);
  assert.equal(j.shortCost, 0.00002);
  assert.equal(j.oi, null);
  assert.equal(j.basis, null);
  assert.equal(analyze([j, a, b]).pair.long, j);
  assert.equal(analyze([j, a, b]).pair.short, b);
});

test('Velocity normalizes settled quote/base rate by the recorded oracle TWAP', () => {
  const v = velocity('SOL', { status: 'active', markPrice: 100, oraclePrice: 100, openInterest: { long: 4, short: -6 } }, {
    ts: now / 1000 - 3600, oraclePriceTwap: 200, fundingRateLong: '-0.004', fundingRateShort: '-0.002',
  }, now);
  assert.equal(v.longCost, -0.00002);
  assert.equal(v.shortCost, 0.00001);
  assert.equal(v.oi, 500);
  assert.ok(isFresh(v, now));
  assert.ok(!isFresh(v, now + 180_000));
  assert.ok(!isFresh({ ...v, rateTime: now - 5_400_000 }, now));
});

test('distinct venue pair required; no-data and invalid rates never trigger alerts', () => {
  assert.equal(analyze([a]).pair, null);
  assert.equal(analyze([]).long, null);
  assert.deepEqual(pacifica({ data: [{ symbol: 'SOL', timestamp: now, funding: '' }] }), []);
  assert.equal(crossesThreshold(0.02, 0.03, 0.03), true);
  assert.equal(crossesThreshold(0.03, 0.04, 0.03), false);
  assert.equal(crossesThreshold(null, null, 0), false);
});
