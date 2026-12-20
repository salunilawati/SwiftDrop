import test from 'node:test';
import assert from 'node:assert/strict';
import { Order, STATUSES, User } from '../models.js';

test('Order schema adds cancellation and COD fields without requiring them on existing records', () => {
  assert.ok(STATUSES.includes('Cancelled'));
  for (const field of [
    'cancelledAt',
    'cancelledBy',
    'cancellationReason',
    'pickupCoordinates.lat',
    'pickupCoordinates.lng',
    'dropoffCoordinates.lat',
    'dropoffCoordinates.lng',
    'paymentMethod',
    'paymentStatus',
    'totalAmount',
    'amountCollected',
    'amountRemitted',
  ]) {
    assert.ok(Order.schema.path(field), `${field} is part of Order`);
    assert.notEqual(
      Order.schema.path(field).isRequired,
      true,
      `${field} remains optional for existing orders`,
    );
  }
});

test('Order stores complete pickup and delivery addresses', () => {
  for (const field of ['pickupAddress', 'dropAddress']) {
    assert.ok(Order.schema.path(field), `${field} is part of Order`);
    assert.equal(Order.schema.path(field).isRequired, true, `${field} is required for new orders`);
    assert.equal(Order.schema.path(field).options.maxlength, 200);
  }
});

test('user profile pictures are optional and bounded', () => {
  const picture = User.schema.path('profilePicture');
  assert.ok(picture);
  assert.equal(picture.isRequired, undefined);
  assert.equal(picture.options.maxlength, 100_000);
});

test('OTP is excluded from normal Mongoose query results', () => {
  assert.equal(Order.schema.path('otp').options.select, false);
});
