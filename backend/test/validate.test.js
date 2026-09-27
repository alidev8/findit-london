const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isUkPhone, isUkPostcode, normalisePostcode, postcodeDistrict,
  normaliseReward, isEmail, normaliseEmail, isPastOrToday, clampInt,
} = require('../lib/validate');

test('accepts UK mobile and landline numbers in common formats', () => {
  for (const n of ['07700 900123', '07700900123', '+44 7700 900123', '020 7946 0958', '0161 496 0000', '(020) 7946-0958']) {
    assert.equal(isUkPhone(n), true, n);
  }
});

test('rejects numbers that are not UK phone numbers', () => {
  for (const n of ['', '12345', '+1 415 555 0100', '0770090012', 'phone me']) {
    assert.equal(isUkPhone(n), false, n);
  }
});

test('normalises and validates UK postcodes', () => {
  assert.equal(normalisePostcode('w1b3ag'), 'W1B 3AG');
  assert.equal(normalisePostcode('  sw1a   1aa '), 'SW1A 1AA');
  assert.equal(isUkPostcode('ec1a 1bb'), true);
  assert.equal(isUkPostcode('N1C 4AP'), true);
  assert.equal(isUkPostcode('12345'), false);
  assert.equal(isUkPostcode('W1B 3A'), false);
});

test('extracts the postcode district', () => {
  assert.equal(postcodeDistrict('W1B 3AG'), 'W1B');
  assert.equal(postcodeDistrict('sw1a1aa'), 'SW1A');
  assert.equal(postcodeDistrict(''), '');
});

test('stores rewards in pounds', () => {
  assert.equal(normaliseReward('50'), '£50');
  assert.equal(normaliseReward('£25.50'), '£25.50');
  assert.equal(normaliseReward('1,000 GBP'), '£1000');
  assert.equal(normaliseReward(''), null);
  assert.equal(normaliseReward('a coffee'), 'a coffee');
});

test('validates and normalises email addresses', () => {
  assert.equal(isEmail('ali.owner@demo.test'), true);
  assert.equal(isEmail('not-an-email'), false);
  assert.equal(normaliseEmail('  Ali.Owner@Demo.TEST '), 'ali.owner@demo.test');
});

test('rejects dates in the future', () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(isPastOrToday(today), true);
  assert.equal(isPastOrToday('2020-01-01'), true);
  assert.equal(isPastOrToday('2999-01-01'), false);
  assert.equal(isPastOrToday('27/09/2026'), false);
});

test('clamps paging values', () => {
  assert.equal(clampInt('500', 20, 1, 100), 100);
  assert.equal(clampInt('-3', 20, 1, 100), 1);
  assert.equal(clampInt('abc', 20, 1, 100), 20);
});
