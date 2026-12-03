import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTime12Hour } from '../../src/utils/hotelTime.js';

test('formatTime12Hour formats 24h hotel check-in and check-out times cleanly', () => {
  assert.equal(formatTime12Hour('10:00'), '10:00 AM');
  assert.equal(formatTime12Hour('14:00:00'), '2:00 PM');
  assert.equal(formatTime12Hour('22:00'), '10:00 PM');
  assert.equal(formatTime12Hour('00:00'), '12:00 AM');
  assert.equal(formatTime12Hour('12:30'), '12:30 PM');
  assert.equal(formatTime12Hour(null), '');
});
