import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateCredentials,
  validateRegistration,
  validateRiderApplication,
  validateOrderInput,
  validateCancellation,
  validateProfilePicture,
  validateCustomerNameUpdate,
} from '../validation.js';
import {
  CANCELLABLE_STATUSES,
  OTP_COOLDOWN_MS,
  OTP_MAX_ATTEMPTS,
  canCancelBeforePickup,
  isFullCodCollection,
  otpLockUntil,
  outstandingCash,
} from '../orderPolicy.js';

const areas = ['Kalanki', 'Ratnapark'];
const customer = {
  name: '  Sam User ',
  email: ' SAM@example.com ',
  phone: '9800000000',
  password: 'password123',
};

test('profile pictures accept supported image data and can be cleared', () => {
  const picture = 'data:image/webp;base64,aGVsbG8=';
  assert.equal(validateProfilePicture(picture), picture);
  assert.equal(validateProfilePicture(''), '');
  assert.throws(() => validateProfilePicture('https://example.com/photo.jpg'), /valid JPG/);
  assert.throws(() => validateProfilePicture(`data:image/png;base64,${'a'.repeat(100_000)}`));
});

test('customer name update accepts only a non-empty bounded name', () => {
  assert.deepEqual(validateCustomerNameUpdate({ name: '  Sam Customer  ' }), { name: 'Sam Customer' });
  assert.throws(() => validateCustomerNameUpdate({ name: ' ' }), /Name is required/);
  assert.throws(() => validateCustomerNameUpdate({ name: 'x'.repeat(101) }), /100 characters/);
  assert.throws(
    () => validateCustomerNameUpdate({ name: 'Sam', role: 'admin' }),
    /Only the customer name/,
  );
  assert.throws(
    () => validateCustomerNameUpdate({ name: 'Sam', license: 'changed' }),
    /Only the customer name/,
  );
});
const order = {
  senderName: 'Sam',
  senderPhone: '9800000000',
  receiverName: 'Lee',
  receiverPhone: '9811111111',
  pickupArea: 'Kalanki',
  pickupAddress: 'Main road',
  dropArea: 'Ratnapark',
  dropAddress: 'Bus park',
  parcelType: 'Box',
  description: 'Books',
  weight: '2.5',
};

test('registration trims fields and normalizes email', () => {
  assert.deepEqual(validateRegistration(customer), {
    name: 'Sam User',
    email: 'sam@example.com',
    phone: '9800000000',
    password: 'password123',
  });
});

test('credentials reject malformed email and empty password', () => {
  assert.throws(() => validateCredentials({ email: 'bad', password: 'x' }), /valid email/);
  assert.throws(
    () => validateCredentials({ email: 'a@b.com', password: '  ' }),
    /Password is required/,
  );
});

test('registration rejects invalid Nepal phone and oversized bcrypt password', () => {
  assert.throws(() => validateRegistration({ ...customer, phone: '123' }), /10-digit/);
  assert.throws(() => validateRegistration({ ...customer, password: 'x'.repeat(73) }), /72 bytes/);
});

test('rider applications require a supported area and vehicle', () => {
  assert.equal(
    validateRiderApplication(
      { ...customer, area: 'Kalanki', vehicle: 'Scooter', license: 'NPL-123' },
      areas,
    ).area,
    'Kalanki',
  );
  assert.throws(
    () =>
      validateRiderApplication(
        { ...customer, area: 'Elsewhere', vehicle: 'Scooter', license: 'NPL-123' },
        areas,
      ),
    /supported delivery area/,
  );
});

test('orders validate supported areas, contacts, parcel type and weight', () => {
  assert.equal(validateOrderInput(order, areas).weight, 2.5);
  assert.deepEqual(
    validateOrderInput(
      {
        ...order,
        pickupCoordinates: { lat: 27.7, lng: 85.3 },
        dropoffCoordinates: { lat: 27.71, lng: 85.31 },
      },
      areas,
    ).pickupCoordinates,
    { lat: 27.7, lng: 85.3 },
  );
  assert.throws(
    () => validateOrderInput({ ...order, pickupCoordinates: { lat: 100, lng: 85.3 } }, areas),
    /latitude is invalid/,
  );
  assert.throws(() => validateOrderInput({ ...order, weight: 21 }, areas), /between 0.1 and 20/);
  assert.throws(
    () => validateOrderInput({ ...order, dropArea: 'Elsewhere' }, areas),
    /supported pickup and drop-off/,
  );
  assert.throws(() => validateOrderInput({ ...order, receiverPhone: '555' }, areas), /10-digit/);
});

test('orders require complete pickup and delivery addresses', () => {
  const validated = validateOrderInput(order, areas);
  assert.equal(validated.pickupAddress, 'Main road');
  assert.equal(validated.dropAddress, 'Bus park');

  assert.throws(
    () => validateOrderInput({ ...order, pickupAddress: '   ' }, areas),
    /Pickup address is required/,
  );
  assert.throws(
    () => validateOrderInput({ ...order, dropAddress: '' }, areas),
    /Drop-off address is required/,
  );
  assert.throws(
    () => validateOrderInput({ ...order, pickupAddress: 'x'.repeat(201) }, areas),
    /Pickup address must be 200 characters or fewer/,
  );
});

test('cancellation reason has a bounded size and COD balance subtracts remittance', () => {
  assert.equal(validateCancellation({ reason: 'Changed address' }), 'Changed address');
  assert.throws(() => validateCancellation({ reason: 'x'.repeat(301) }), /300 characters/);
  assert.equal(
    outstandingCash([{ amountCollected: 100, amountRemitted: 40 }, { amountCollected: 30 }]),
    90,
  );
  assert.equal(isFullCodCollection(100, 100), true);
  assert.equal(isFullCodCollection(50, 100), false);
});

test('OTP lockout starts after five failures for fifteen minutes', () => {
  const now = 1_700_000_000_000;
  assert.equal(OTP_MAX_ATTEMPTS, 5);
  assert.equal(otpLockUntil(4, now), null);
  assert.equal(otpLockUntil(5, now).getTime(), now + OTP_COOLDOWN_MS);
});

test('only pre-pickup states are cancellable', () => {
  assert.deepEqual(CANCELLABLE_STATUSES, ['Pending', 'Assigned', 'Accepted']);
  assert.equal(canCancelBeforePickup('Accepted'), true);
  assert.equal(canCancelBeforePickup('Picked Up'), false);
});
