import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeDeliveryStops } from '../routeOptimizer.js';

test('multi-order route always visits each pickup before its dropoff', () => {
  const result = optimizeDeliveryStops('Ratnapark', [
    { orderId: 'a', type: 'pickup', area: 'Kalanki' },
    { orderId: 'a', type: 'dropoff', area: 'Boudha' },
    { orderId: 'b', type: 'pickup', area: 'Thamel' },
    { orderId: 'b', type: 'dropoff', area: 'Koteshwor' },
  ]);

  for (const id of ['a', 'b']) {
    const pickup = result.stops.findIndex(stop => stop.orderId === id && stop.type === 'pickup');
    const dropoff = result.stops.findIndex(stop => stop.orderId === id && stop.type === 'dropoff');
    assert.ok(pickup >= 0 && pickup < dropoff);
  }
  assert.ok(result.distance > 0);
});

test('route with completed pickup includes only its pending dropoff', () => {
  const result = optimizeDeliveryStops('Ratnapark', [
    { orderId: 'a', type: 'dropoff', area: 'Boudha', pickupComplete: true },
  ]);
  assert.deepEqual(
    result.stops.map(stop => stop.type),
    ['dropoff'],
  );
});

test('route optimizer rejects a dropoff with no pickup dependency', () => {
  assert.throws(
    () => optimizeDeliveryStops('Ratnapark', [{ orderId: 'a', type: 'dropoff', area: 'Boudha' }]),
    /pickup stop/,
  );
});
