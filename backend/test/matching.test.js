const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreMatch, shouldSuggest } = require('../lib/matching');

const wallet = {
  lost_category_id: 3, found_category_id: 3,
  lost_item_name: 'Brown leather wallet', found_item_name: 'Brown wallet',
  lost_colors: 'Brown', found_colors: 'Brown',
  lost_brand: 'Fossil', found_brand: 'Fossil',
  lost_city: 'Westminster', found_city: 'Westminster',
  lost_postcode: 'W1B 3AG', found_postcode: 'W1B 5BT',
  lost_date: '2026-09-18', found_date: '2026-09-19',
};

test('a near-identical pair scores highly and explains why', () => {
  const { score, reason } = scoreMatch(wallet);
  assert.ok(score >= 90, `expected >= 90, got ${score}`);
  assert.match(reason, /same category/);
  assert.match(reason, /same postcode area \(W1B\)/);
  assert.match(reason, /same brand/);
});

test('unrelated items score low', () => {
  const { score } = scoreMatch({
    lost_category_id: 1, found_category_id: 4,
    lost_item_name: 'Black Kindle Paperwhite', found_item_name: 'House keys with red keyring',
    lost_colors: 'Black', found_colors: 'Red, Silver',
    lost_city: 'Southwark', found_city: 'Islington',
  });
  assert.ok(score < 25, `expected < 25, got ${score}`);
});

test('an item "found" well before it was lost is marked down', () => {
  const backpack = {
    lost_category_id: 2, found_category_id: 2,
    lost_item_name: 'Black backpack', found_item_name: 'Black Herschel backpack',
    lost_colors: 'Black', found_colors: 'Black',
    lost_date: '2026-09-18', found_date: '2026-09-18',
  };
  const normal = scoreMatch(backpack).score;
  const impossible = scoreMatch({ ...backpack, found_date: '2026-09-01' });
  assert.ok(normal < 100, `pick a pair below the cap, got ${normal}`);
  assert.ok(impossible.score < normal);
  assert.match(impossible.reason, /found before it was lost/);
});

test('borough and postcode district both add to the score', () => {
  const base = { ...wallet, lost_city: 'Camden', found_city: 'Hackney', lost_postcode: 'NW1 0AA', found_postcode: 'E8 1AA' };
  const nearby = { ...base, found_city: 'Camden', found_postcode: 'NW1 9ZZ' };
  assert.match(scoreMatch(nearby).reason, /same borough \/ city/);
  assert.match(scoreMatch(nearby).reason, /same postcode area \(NW1\)/);
  assert.doesNotMatch(scoreMatch(base).reason, /same borough|same postcode/);
});

test('scores are always between 0 and 100', () => {
  for (const pair of [wallet, {}, { ...wallet, lost_serial_number: 'X1', found_serial_number: 'x1' }]) {
    const { score } = scoreMatch(pair);
    assert.ok(score >= 0 && score <= 100, String(score));
  }
});

test('weak pairs are only suggested within the same category', () => {
  assert.equal(shouldSuggest({ lost_category_id: 1, found_category_id: 2 }, 55), true);
  assert.equal(shouldSuggest({ lost_category_id: 1, found_category_id: 2 }, 30), false);
  assert.equal(shouldSuggest({ lost_category_id: 2, found_category_id: 2 }, 30), true);
  assert.equal(shouldSuggest({ lost_category_id: 2, found_category_id: 2 }, 10), false);
});
