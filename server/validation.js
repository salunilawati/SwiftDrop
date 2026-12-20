const EMAIL = /^\S+@\S+\.\S+$/;
const NEPALI_PHONE = /^9\d{9}$/;
const PARCEL_TYPES = new Set(['Document', 'Box', 'Food', 'Other']);
const VEHICLES = new Set(['Motorbike', 'Scooter', 'Bicycle']);

function invalid(message) {
  throw Object.assign(new Error(message), { status: 400 });
}

function bodyObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    invalid('Request body must be an object');
  return body;
}

function text(value, label, max = 200) {
  if (typeof value !== 'string') invalid(`${label} is required`);
  const result = value.trim();
  if (!result) invalid(`${label} is required`);
  if (result.length > max) invalid(`${label} must be ${max} characters or fewer`);
  return result;
}

function email(value) {
  const result = text(value, 'Email').toLowerCase();
  if (!EMAIL.test(result)) invalid('Enter a valid email address');
  return result;
}

function phone(value, label = 'Phone') {
  const result = text(value, label);
  if (!NEPALI_PHONE.test(result)) invalid(`${label} must be a 10-digit Nepal mobile number`);
  return result;
}

function coordinates(value, label) {
  if (value == null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value))
    invalid(`${label} must include latitude and longitude`);

  const lat = Number(value.lat);
  const lng = Number(value.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) invalid(`${label} latitude is invalid`);
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) invalid(`${label} longitude is invalid`);
  return { lat, lng };
}

export function validateProfilePicture(value) {
  if (
    typeof value !== 'string' ||
    value.length > 100_000 ||
    (value !== '' && !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
  ) {
    invalid('Choose a valid JPG, PNG or WebP profile picture');
  }
  return value;
}

export function validateCustomerNameUpdate(body) {
  const input = bodyObject(body);
  if (Object.keys(input).length !== 1 || !Object.hasOwn(input, 'name')) {
    invalid('Only the customer name can be updated');
  }
  return { name: text(input.name, 'Name', 100) };
}

export function validateCredentials(body) {
  const input = bodyObject(body);
  const address = email(input.email);
  const password = typeof input.password === 'string' ? input.password : '';
  if (!password.trim()) invalid('Password is required');
  return { email: address, password };
}

export function validateRegistration(body) {
  const input = bodyObject(body);
  const name = text(input.name, 'Name', 100);
  const address = email(input.email);
  const mobile = phone(input.phone);
  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 8) invalid('Password needs at least 8 characters');
  if (Buffer.byteLength(password, 'utf8') > 72) invalid('Password must be 72 bytes or fewer');
  return { name, email: address, phone: mobile, password };
}

export function validateRiderApplication(body, areas) {
  const input = bodyObject(body);
  const account = validateRegistration(input);
  const area = text(input.area, 'Area');
  if (!areas.includes(area)) invalid('Choose a supported delivery area');
  const vehicle = text(input.vehicle, 'Vehicle');
  if (!VEHICLES.has(vehicle)) invalid('Choose a supported vehicle');
  const license = text(input.license, 'License or ID number');
  return { ...account, area, vehicle, license };
}

export function validateOrderInput(body, areas) {
  const input = bodyObject(body);
  const pickupArea = text(input.pickupArea, 'Pickup area');
  const dropArea = text(input.dropArea, 'Drop-off area');
  if (!areas.includes(pickupArea) || !areas.includes(dropArea))
    invalid('Choose supported pickup and drop-off areas');

  const weight = Number(input.weight);
  if (!Number.isFinite(weight) || weight < 0.1 || weight > 20)
    invalid('Weight must be between 0.1 and 20 kg');

  const parcelType = text(input.parcelType, 'Parcel type');
  if (!PARCEL_TYPES.has(parcelType)) invalid('Choose a supported parcel type');
  const description = input.description == null ? '' : String(input.description).trim();
  if (description.length > 500) invalid('Description must be 500 characters or fewer');

  return {
    senderName: text(input.senderName, 'Sender name'),
    senderPhone: phone(input.senderPhone, 'Sender phone'),
    receiverName: text(input.receiverName, 'Recipient name'),
    receiverPhone: phone(input.receiverPhone, 'Recipient phone'),
    pickupArea,
    pickupAddress: text(input.pickupAddress, 'Pickup address'),
    pickupCoordinates: coordinates(input.pickupCoordinates, 'Pickup location'),
    dropArea,
    dropAddress: text(input.dropAddress, 'Drop-off address'),
    dropoffCoordinates: coordinates(input.dropoffCoordinates, 'Drop-off location'),
    parcelType,
    description,
    weight,
  };
}

export function validateCancellation(body) {
  if (body == null) return '';
  const input = bodyObject(body);
  const reason = input.reason == null ? '' : String(input.reason).trim();
  if (reason.length > 300) invalid('Cancellation reason must be 300 characters or fewer');
  return reason;
}
