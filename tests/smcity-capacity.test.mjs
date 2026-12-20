import test from 'node:test';
import assert from 'node:assert/strict';
import {capacityBalance} from '../sm1/hud.js';

test('distinguishes missing demand from exactly enough capacity', () => {
  assert.equal(capacityBalance(undefined), null);
  assert.equal(capacityBalance({free: 3, waiting: 3, deficit: 0}), 0);
});

test('only offers places left after waiting demand and reserves', () => {
  assert.equal(capacityBalance({free: 165, waiting: 0, deficit: 0}), 165);
  assert.equal(capacityBalance({free: 11, waiting: 1, deficit: 0}), 10);
});

test('reports the simulation shortfall even when occupancy exceeds capacity', () => {
  assert.equal(capacityBalance({free: 0, waiting: 43, deficit: 43}), -43);
  assert.equal(capacityBalance({free: 0, waiting: 43, deficit: 48}), -48);
});
