import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { io as createClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';
import { attachRealtime } from '../realtime.js';

const CUSTOMER = '111111111111111111111111';
const RIDER = '222222222222222222222222';
const ORDER = '333333333333333333333333';
const SECRET = 'socket-test-secret';

test('Socket.IO requires JWT and scopes live updates to authorized order rooms', async () => {
  const users = new Map([
    [CUSTOMER, { _id: CUSTOMER, role: 'customer', status: 'active' }],
    [RIDER, { _id: RIDER, role: 'rider', status: 'active' }],
    [
      '555555555555555555555555',
      { _id: '555555555555555555555555', role: 'admin', status: 'active' },
    ],
  ]);
  const userModel = { findById: id => ({ select: async () => users.get(String(id)) }) };
  const orderModel = {
    findById: id => ({
      select: async () =>
        String(id) === ORDER
          ? { _id: ORDER, customer: CUSTOMER, rider: RIDER, status: 'In Transit' }
          : null,
    }),
    find: () => ({ select: async () => [{ _id: ORDER, id: ORDER }] }),
  };
  const server = createServer();
  const io = attachRealtime(server, {
    jwtSecret: SECRET,
    clientUrl: 'http://localhost',
    UserModel: userModel,
    OrderModel: orderModel,
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const token = id => jwt.sign({ id }, SECRET);
  const customer = createClient(url, {
    auth: { token: token(CUSTOMER) },
    transports: ['websocket'],
  });
  const rider = createClient(url, { auth: { token: token(RIDER) }, transports: ['websocket'] });
  const admin = createClient(url, {
    auth: { token: token('555555555555555555555555') },
    transports: ['websocket'],
  });

  try {
    await Promise.all([
      new Promise((resolve, reject) => {
        customer.once('connect', resolve);
        customer.once('connect_error', reject);
      }),
      new Promise((resolve, reject) => {
        rider.once('connect', resolve);
        rider.once('connect_error', reject);
      }),
      new Promise((resolve, reject) => {
        admin.once('connect', resolve);
        admin.once('connect_error', reject);
      }),
    ]);
    const watch = (socket, orderId) =>
      new Promise(resolve => socket.emit('order:watch', orderId, resolve));
    assert.deepEqual(await watch(customer, ORDER), { ok: true });
    assert.deepEqual(await watch(customer, '444444444444444444444444'), { ok: false });
    assert.deepEqual(await watch(rider, ORDER), { ok: false });

    const update = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('location event timed out')), 1000);
      customer.once('delivery:location', data => {
        clearTimeout(timer);
        resolve(data);
      });
    });
    const ack = await new Promise(resolve =>
      rider.emit('rider:location', { lat: 27.7, lng: 85.3 }, resolve),
    );
    assert.equal(ack.ok, true);
    const updateResult = await update;
    assert.equal(updateResult.orderId, ORDER);
    assert.equal(updateResult.riderId, RIDER);
    assert.equal(updateResult.lat, 27.7);
    assert.equal(updateResult.lng, 85.3);
    assert.ok(Number.isFinite(Date.parse(updateResult.updatedAt)));
    const lateUpdate = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('location snapshot timed out')), 1000);
      admin.once('delivery:location', data => {
        clearTimeout(timer);
        resolve(data);
      });
    });
    assert.deepEqual(await watch(admin, ORDER), { ok: true });
    assert.deepEqual(await lateUpdate, updateResult);
    assert.deepEqual(
      await new Promise(resolve => rider.emit('rider:location', { lat: 120, lng: 85 }, resolve)),
      { ok: false },
    );
  } finally {
    customer.disconnect();
    rider.disconnect();
    admin.disconnect();
    await new Promise(resolve => io.close(resolve));
  }
});
