import 'dotenv/config';

import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomInt } from 'crypto';
import { loginLimiter, registerLimiter, applyLimiter } from './loginLimiter.js';

import { User, Order } from './models.js';
import {
  MinHeap,
  AREAS,
  dijkstra,
  mergeSort,
  hungarianAssignment,
  greedyAssignment,
} from './algorithms.js';
import {
  validateCredentials,
  validateRegistration,
  validateRiderApplication,
  validateOrderInput,
  validateCancellation,
  validateProfilePicture,
  validateCustomerNameUpdate,
} from './validation.js';
import {
  CANCELLABLE_STATUSES,
  OTP_MAX_ATTEMPTS,
  isFullCodCollection,
  otpLockUntil,
  outstandingCash,
} from './orderPolicy.js';
import { optimizeDeliveryStops } from './routeOptimizer.js';
import { attachRealtime } from './realtime.js';

// Environment Variables
const { MONGO_URI, JWT_SECRET, CLIENT_URL, PORT = 5000 } = process.env;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is missing in .env');
}

// Express App Configuration
const app = express();

app.use(cors({ origin: CLIENT_URL }));
app.use('/api/profile', express.json({ limit: '100kb' }));
app.use(express.json({ limit: '20kb' }));

// Helper Functions
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};

// Authentication Middleware
const auth =
  (role = null, activeOnly = true) =>
  async (req, res, next) => {
    let id;

    try {
      id = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET).id;
    } catch {
      fail(401, 'Please log in again');
    }

    req.user = await User.findById(id);

    if (!req.user || (role && req.user.role !== role)) {
      fail(403, 'Not allowed');
    }

    if (activeOnly && req.user.status !== 'active') {
      fail(403, 'Account is not active');
    }

    next();
  };

// Registration Function
async function register(data, extra) {
  await User.create({
    ...data,
    ...extra,
    password: await bcrypt.hash(data.password, 10),
  });
}

// ==========================================
// PUBLIC ROUTES
// ==========================================

// Get Available Delivery Areas
app.get('/api/areas', (req, res) => {
  res.json(AREAS);
});

// Customer Registration
app.post('/api/register', registerLimiter, async (req, res) => {
  await register(validateRegistration(req.body), {
    role: 'customer',
  });

  res.status(201).json({ ok: true });
});

// Rider Application
app.post('/api/apply', applyLimiter, async (req, res) => {
  const application = validateRiderApplication(req.body, AREAS);
  const { area, vehicle, license } = application;

  await register(application, {
    role: 'rider',
    status: 'pending',
    area,
    vehicle: String(vehicle),
    license: String(license),
  });

  res.status(201).json({ ok: true });
});

// User Login
app.post('/api/login', loginLimiter, async (req, res) => {
  const credentials = validateCredentials(req.body);
  const user = await User.findOne({
    email: credentials.email,
  }).select('+password');

  if (!user || !(await bcrypt.compare(credentials.password, user.password))) {
    fail(401, 'Wrong email or password');
  }

  if (user.role === 'customer' && user.status !== 'active') {
    fail(403, 'Account suspended');
  }

  res.json({
    token: jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '1d' }),

    user: {
      name: user.name,
      role: user.role,
      profilePicture: user.profilePicture ?? '',
    },
  });
});

// Every authenticated user can save or clear their own profile picture.
app.patch('/api/profile', auth(null, false), async (req, res) => {
  const profilePicture = validateProfilePicture(req.body?.profilePicture);
  req.user.profilePicture = profilePicture;
  await req.user.save();
  res.json({
    name: req.user.name,
    role: req.user.role,
    profilePicture: req.user.profilePicture,
  });
});

// Customer profile details and name updates are scoped to the authenticated customer.
app.get('/api/customer/profile', auth('customer'), (req, res) => {
  res.json({
    name: req.user.name,
    email: req.user.email,
    phone: req.user.phone,
    profilePicture: req.user.profilePicture ?? '',
  });
});

app.patch('/api/customer/profile', auth('customer'), async (req, res) => {
  const { name } = validateCustomerNameUpdate(req.body);
  req.user.name = name;
  await req.user.save();
  res.json({
    name: req.user.name,
    email: req.user.email,
    phone: req.user.phone,
    profilePicture: req.user.profilePicture ?? '',
  });
});

// ==========================================
// DELIVERY QUOTATION
// ==========================================

// Calculate Delivery Distance and Fare
const quote = ({ pickupArea, dropArea, weight }) => {
  const route = dijkstra(pickupArea, dropArea);
  const kg = Number(weight);

  if (!route || !(kg >= 0.1 && kg <= 20)) {
    fail(400, 'Choose valid areas and a weight from 0.1 to 20 kg');
  }

  return {
    distance: route.distance,
    route: route.path,

    fare: Math.round(60 + 20 * route.distance + 15 * Math.max(0, kg - 1)),
  };
};

// ==========================================
// CUSTOMER ROUTES
// ==========================================

// Get Delivery Quote
app.post('/api/quote', auth('customer'), (req, res) => {
  res.json(quote(validateOrderInput(req.body, AREAS)));
});

// Create New Delivery Order
app.post('/api/orders', auth('customer'), async (req, res) => {
  const data = validateOrderInput(req.body, AREAS);
  const deliveryQuote = quote(data);

  const order = await Order.create({
    ...data,
    ...deliveryQuote,

    customer: req.user.id,
    otp: String(randomInt(100000, 1000000)),
    paymentMethod: 'COD',
    paymentStatus: 'Pending',
    totalAmount: deliveryQuote.fare,
    amountCollected: 0,
    amountRemitted: 0,
  });

  res.status(201).json(order);
});

// Get Customer Orders
app.get('/api/orders', auth('customer'), async (req, res) => {
  res.json(
    await Order.find({
      customer: req.user.id,
    })
      .sort('-createdAt')
      .select('+otp')
      .populate('rider', 'name phone'),
  );
});

// A customer can cancel only before the rider picks up the parcel.
app.post('/api/orders/:id/cancel', auth('customer'), async (req, res) => {
  const reason = validateCancellation(req.body);
  const order = await Order.findOneAndUpdate(
    {
      _id: req.params.id,
      customer: req.user.id,
      status: { $in: CANCELLABLE_STATUSES },
    },
    {
      $set: {
        status: 'Cancelled',
        cancelledAt: new Date(),
        cancelledBy: req.user.id,
        cancellationReason: reason,
      },
      $unset: { rider: 1 },
    },
    { new: true },
  );

  if (!order) fail(400, 'Order not found or it can no longer be cancelled');
  res.json({ ok: true, status: order.status });
});

// ==========================================
// RIDER ROUTES
// ==========================================

// Get Rider Profile and Assigned Orders
app.get('/api/rider', auth('rider', false), async (req, res) => {
  const orders =
    req.user.status === 'active'
      ? await Order.find({ rider: req.user.id }).select('-otp').sort('-createdAt')
      : [];

  const activeOrders = orders.filter(order =>
    ['Assigned', 'Accepted', 'Picked Up', 'In Transit'].includes(order.status),
  );
  const stops = activeOrders.flatMap(order => {
    const orderId = String(order._id);
    const pickupComplete = ['Picked Up', 'In Transit'].includes(order.status);
    return [
      ...(!pickupComplete
        ? [{ orderId, type: 'pickup', area: order.pickupArea, pickupComplete: false }]
        : []),
      { orderId, type: 'dropoff', area: order.dropArea, pickupComplete },
    ];
  });
  const optimizedRoute =
    req.user.status === 'active' && stops.length
      ? optimizeDeliveryStops(req.user.area, stops)
      : { stops: [], distance: 0 };

  res.json({
    profile: req.user,
    orders,
    optimizedRoute,
  });
});

// Update Rider Availability and Area
app.patch('/api/rider', auth('rider'), async (req, res) => {
  const { available, area } = req.body ?? {};

  if (available !== undefined && typeof available !== 'boolean') {
    fail(400, 'Availability must be true or false');
  }

  if (area !== undefined && !AREAS.includes(area)) {
    fail(400, 'Choose a supported delivery area');
  }

  if (typeof available === 'boolean') {
    req.user.available = available;
  }

  if (AREAS.includes(area)) {
    req.user.area = area;
  }

  await req.user.save();

  res.json({ ok: true });
});

// Rider Order Status Steps
const steps = {
  accept: ['Assigned', 'Accepted'],
  pickup: ['Accepted', 'Picked Up'],
  transit: ['Picked Up', 'In Transit'],
};

// Rider Order Actions
app.post('/api/rider/orders/:id/:action', auth('rider'), async (req, res) => {
  const { id, action } = req.params;

  const mine = {
    _id: id,
    rider: req.user.id,
  };

  let done;

  // Reject Assigned Order
  if (action === 'reject') {
    done = await Order.findOneAndUpdate(
      {
        ...mine,
        status: 'Assigned',
      },
      {
        status: 'Pending',

        $unset: {
          rider: 1,
        },

        $addToSet: {
          rejectedBy: req.user.id,
        },
      },
    );
  }

  // Verify OTP and Complete Delivery
  else if (action === 'deliver') {
    const now = new Date();
    const current = await Order.findOne({ ...mine, status: 'In Transit' })
      .select('otpTries otpLockedUntil')
      .lean();

    if (!current) fail(400, 'Order is not ready for delivery');
    if (current.otpLockedUntil && current.otpLockedUntil > now) {
      fail(423, 'OTP is temporarily locked. Contact an admin or wait for the cooldown to end.');
    }

    if (current.otpLockedUntil && current.otpLockedUntil <= now) {
      await Order.updateOne(
        {
          ...mine,
          status: 'In Transit',
          otpTries: { $gte: OTP_MAX_ATTEMPTS },
          otpLockedUntil: current.otpLockedUntil,
        },
        {
          $set: { otpTries: 0 },
          $unset: { otpLockedUntil: 1 },
        },
      );
    }

    const order = await Order.findOneAndUpdate(
      {
        ...mine,
        status: 'In Transit',
        otpTries: { $lt: OTP_MAX_ATTEMPTS },
        $or: [{ otpLockedUntil: { $exists: false } }, { otpLockedUntil: { $lte: now } }],
      },
      {
        $inc: { otpTries: 1 },
        $unset: { otpLockedUntil: 1 },
      },
      { new: true },
    ).select('+otp');

    if (!order)
      fail(423, 'OTP is temporarily locked. Contact an admin or wait for the cooldown to end.');

    if (String(req.body?.otp ?? '') !== order.otp) {
      if (order.otpTries >= OTP_MAX_ATTEMPTS) {
        const lockedUntil = otpLockUntil(order.otpTries, now.getTime());
        await Order.updateOne(
          {
            ...mine,
            status: 'In Transit',
            otpTries: { $gte: OTP_MAX_ATTEMPTS },
            otpLockedUntil: { $exists: false },
          },
          { $set: { otpLockedUntil: lockedUntil } },
        );
        fail(423, 'Too many incorrect codes. OTP is locked for 15 minutes.');
      }
      fail(400, 'Wrong OTP');
    }

    done = await Order.findOneAndUpdate(
      { ...mine, status: 'In Transit' },
      {
        $set: { status: 'Delivered', deliveredAt: new Date() },
        $unset: { otpLockedUntil: 1 },
      },
      { new: true },
    );
  }

  // Record COD collection after delivery has been confirmed.
  else if (action === 'collect') {
    const paymentStatus = req.body?.paymentStatus;
    if (!['Paid', 'Failed'].includes(paymentStatus)) {
      fail(400, 'Payment status must be Paid or Failed');
    }

    const eligible = await Order.findOne({
      ...mine,
      status: 'Delivered',
      paymentMethod: 'COD',
      paymentStatus: { $in: ['Pending', 'Failed'] },
    }).select('totalAmount fare');

    if (!eligible) fail(400, 'This COD order is not ready for collection');

    const amount = Number(req.body?.amount);
    const total = Number(eligible.totalAmount ?? eligible.fare);
    if (paymentStatus === 'Paid' && !isFullCodCollection(amount, total)) {
      fail(400, 'Collected amount must equal the COD delivery total');
    }

    const changes =
      paymentStatus === 'Paid'
        ? {
            paymentStatus,
            amountCollected: amount,
            collectedBy: req.user.id,
            collectedAt: new Date(),
          }
        : {
            paymentStatus,
            amountCollected: 0,
            collectedBy: req.user.id,
            collectedAt: new Date(),
          };

    done = await Order.findOneAndUpdate(
      {
        ...mine,
        status: 'Delivered',
        paymentMethod: 'COD',
        paymentStatus: { $in: ['Pending', 'Failed'] },
      },
      { $set: changes },
      { new: true },
    );
  }

  // Accept, Pickup or Start Transit
  else if (Object.hasOwn(steps, action)) {
    const [from, to] = steps[action];

    done = await Order.findOneAndUpdate(
      {
        ...mine,
        status: from,
      },
      {
        status: to,
      },
    );
  }

  if (!done) {
    fail(400, 'That action is not available for this order');
  }

  res.json({ ok: true });
});

// ==========================================
// ADMIN ROUTES
// ==========================================

const admin = auth('admin');

// Get All Users, Orders and Revenue
app.get('/api/admin', admin, async (req, res) => {
  const [users, found] = await Promise.all([
    User.find({
      role: { $ne: 'admin' },
    }),

    Order.find().select('-otp').populate('rider customer', 'name'),
  ]);

  // Sorting Options
  const by = {
    date: (a, b) => b.createdAt - a.createdAt,
    distance: (a, b) => a.distance - b.distance,
    fare: (a, b) => b.fare - a.fare,
  };

  const codOrders = found.filter(o => o.paymentMethod === 'COD');
  const statusCounts = Object.fromEntries(
    ['Pending', 'Assigned', 'Accepted', 'Picked Up', 'In Transit', 'Delivered', 'Cancelled'].map(
      status => [status, found.filter(order => order.status === status).length],
    ),
  );
  const areaCounts = new Map();
  for (const order of found)
    areaCounts.set(order.pickupArea, (areaCounts.get(order.pickupArea) ?? 0) + 1);
  const riderCash = new Map();
  for (const order of codOrders) {
    if (!order.rider) continue;
    const id = String(order.rider._id);
    const entry = riderCash.get(id) ?? {
      riderId: id,
      riderName: order.rider.name,
      outstanding: 0,
    };
    entry.outstanding += Math.max(
      0,
      Number(order.amountCollected ?? 0) - Number(order.amountRemitted ?? 0),
    );
    riderCash.set(id, entry);
  }

  const dailyCounts = new Map();
  const monthlyCounts = new Map();
  for (const order of found) {
    const createdAt = order.createdAt instanceof Date ? order.createdAt : new Date(order.createdAt);
    if (Number.isNaN(createdAt.getTime())) continue;
    const day = createdAt.toISOString().slice(0, 10);
    const month = day.slice(0, 7);
    dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + 1);
    monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
  }

  const today = new Date();
  const ordersPerDay = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 6 + offset),
    );
    const key = date.toISOString().slice(0, 10);
    return { date: key, count: dailyCounts.get(key) ?? 0 };
  });
  const ordersPerMonth = Array.from({ length: 12 }, (_, offset) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11 + offset, 1));
    const key = date.toISOString().slice(0, 7);
    return { month: key, count: monthlyCounts.get(key) ?? 0 };
  });
  const riderPerformance = users
    .filter(user => user.role === 'rider')
    .map(rider => {
      const assignedOrders = found.filter(
        order => String(order.rider?._id ?? order.rider ?? '') === String(rider._id),
      );
      const deliveredOrders = assignedOrders.filter(order => order.status === 'Delivered');
      return {
        riderId: String(rider._id),
        name: rider.name,
        status: rider.status,
        assigned: assignedOrders.length,
        delivered: deliveredOrders.length,
        active: assignedOrders.filter(order =>
          ['Assigned', 'Accepted', 'Picked Up', 'In Transit'].includes(order.status),
        ).length,
        paidRevenue: deliveredOrders
          .filter(order => order.paymentStatus === 'Paid')
          .reduce((sum, order) => sum + Number(order.totalAmount ?? order.fare ?? 0), 0),
      };
    });

  res.json({
    users,

    orders: mergeSort(found, by[req.query.sort] ?? by.date),

    revenue: found
      .filter(o => o.status === 'Delivered' && o.paymentStatus === 'Paid')
      .reduce((sum, o) => sum + Number(o.totalAmount ?? o.fare ?? 0), 0),
    analytics: {
      statusCounts,
      ordersByPickupArea: [...areaCounts.entries()]
        .map(([area, count]) => ({ area, count }))
        .sort((a, b) => b.count - a.count),
      availableRiders: users.filter(
        user => user.role === 'rider' && user.status === 'active' && user.available,
      ).length,
      activeDeliveries:
        statusCounts.Assigned +
        statusCounts.Accepted +
        statusCounts['Picked Up'] +
        statusCounts['In Transit'],
      ordersPerDay,
      ordersPerMonth,
      riderPerformance,
    },
    paymentSummary: {
      cashCollected: codOrders.reduce((sum, o) => sum + Number(o.amountCollected ?? 0), 0),
      cashOutstanding: outstandingCash(codOrders),
      byRider: [...riderCash.values()],
    },
  });
});

// Current admin-only tracking data; rider coordinates are sent separately over Socket.IO.
app.get('/api/admin/tracking', admin, async (req, res) => {
  const activeStatuses = ['Assigned', 'Accepted', 'Picked Up', 'In Transit'];
  const [orders, riderUsers] = await Promise.all([
    Order.find({ status: { $in: activeStatuses } })
      .select('-otp')
      .populate('customer', 'name phone')
      .populate('rider', 'name phone area available status vehicle')
      .sort('-createdAt'),
    User.find({ role: 'rider' }).select('name phone area status available vehicle profilePicture'),
  ]);

  const activeCountByRider = new Map();
  for (const order of orders) {
    if (!order.rider) continue;
    const id = String(order.rider._id);
    activeCountByRider.set(id, (activeCountByRider.get(id) ?? 0) + 1);
  }

  const riders = riderUsers.map(rider => {
    const activeAssignments = activeCountByRider.get(String(rider._id)) ?? 0;
    const availability =
      rider.status !== 'active' || !rider.available
        ? 'unavailable'
        : activeAssignments > 0
          ? 'busy'
          : 'available';
    return {
      id: String(rider._id),
      name: rider.name,
      profilePicture: rider.profilePicture ?? '',
      phone: rider.phone,
      area: rider.area,
      vehicle: rider.vehicle,
      status: rider.status,
      availability,
      activeAssignments,
    };
  });

  res.json({ orders, riders });
});

// Approve, Reject or Suspend Users and Riders
app.patch('/api/admin/users/:id', admin, async (req, res) => {
  const status = req.body?.status;

  if (!['active', 'rejected', 'suspended'].includes(status)) {
    fail(400, 'Invalid status');
  }

  await User.updateOne(
    {
      _id: req.params.id,
      role: { $ne: 'admin' },
    },
    {
      status,

      ...(status !== 'active' && {
        available: false,
      }),
    },
  );

  res.json({ ok: true });
});

// Admin can clear a temporary OTP lock without seeing or returning the OTP.
app.post('/api/admin/orders/:id/otp/reset', admin, async (req, res) => {
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, status: 'In Transit' },
    {
      $set: { otpTries: 0 },
      $unset: { otpLockedUntil: 1 },
    },
    { new: true },
  ).select('-otp');

  if (!order) fail(404, 'In-transit order not found');
  res.json({ ok: true });
});

// Admin confirms that COD collected by a rider has been handed in.
app.post('/api/admin/orders/:id/remit', admin, async (req, res) => {
  const order = await Order.findOne({
    _id: req.params.id,
    status: 'Delivered',
    paymentMethod: 'COD',
    paymentStatus: 'Paid',
  }).select('amountCollected amountRemitted');

  if (!order) fail(404, 'Collected COD order not found');

  const collected = Number(order.amountCollected ?? 0);
  const remitted = Number(order.amountRemitted ?? 0);
  if (collected <= remitted) fail(400, 'There is no outstanding cash to record');

  const updateFilter = {
    _id: order._id,
    status: 'Delivered',
    paymentStatus: 'Paid',
    amountCollected: collected,
    ...(remitted > 0
      ? { amountRemitted: remitted }
      : { $or: [{ amountRemitted: 0 }, { amountRemitted: { $exists: false } }] }),
  };

  const remittedOrder = await Order.findOneAndUpdate(
    updateFilter,
    {
      $set: {
        amountRemitted: collected,
        remittedBy: req.user.id,
        remittedAt: new Date(),
      },
    },
    { new: true },
  ).select('-otp');

  if (!remittedOrder) fail(409, 'Cash record changed; refresh and try again');
  res.json({ ok: true, amountRemitted: remittedOrder.amountRemitted });
});

// Assign Rider to Delivery Order
app.post('/api/admin/orders/assign-batch', admin, async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.body?.limit) || 30));
  const [orders, riders] = await Promise.all([
    Order.find({ status: 'Pending', rider: { $exists: false } })
      .sort('createdAt')
      .limit(limit),
    User.find({ role: 'rider', status: 'active', available: true }).select('area name'),
  ]);

  if (!orders.length || !riders.length) {
    return res.json({ assigned: 0, unmatched: orders.length, comparison: null });
  }

  const loads = await Promise.all(
    riders.map(rider =>
      Order.countDocuments({
        rider: rider._id,
        status: { $nin: ['Pending', 'Delivered', 'Cancelled'] },
      }),
    ),
  );
  const eligibleCosts = orders.map(order =>
    riders.map((rider, index) => {
      if (order.rejectedBy.some(id => String(id) === String(rider._id))) return Infinity;
      const distance = dijkstra(rider.area, order.pickupArea)?.distance;
      return distance === undefined ? Infinity : distance + 2 * loads[index];
    }),
  );

  // Dummy columns let the optimizer leave orders unassigned when no rider is eligible.
  const dummyPenalty = 1_000_000;
  const matrix = eligibleCosts.map(row => [
    ...row.map(cost => (Number.isFinite(cost) ? cost : dummyPenalty * 1000)),
    ...Array(orders.length).fill(dummyPenalty),
  ]);
  const optimized = hungarianAssignment(matrix);
  const baseline = greedyAssignment(eligibleCosts);
  let assigned = 0;

  for (let index = 0; index < orders.length; index++) {
    const riderIndex = optimized.assignments[index];
    if (
      riderIndex < 0 ||
      riderIndex >= riders.length ||
      !Number.isFinite(eligibleCosts[index][riderIndex])
    )
      continue;
    const result = await Order.updateOne(
      { _id: orders[index]._id, status: 'Pending', rider: { $exists: false } },
      { $set: { rider: riders[riderIndex]._id, status: 'Assigned' } },
    );
    if (result.modifiedCount) assigned++;
  }

  const score = result =>
    result.assignments.reduce(
      (sum, riderIndex, orderIndex) =>
        sum + (riderIndex < 0 ? 0 : eligibleCosts[orderIndex][riderIndex]),
      0,
    );
  res.json({
    assigned,
    unmatched: orders.length - assigned,
    comparison: {
      datasetOrders: orders.length,
      availableRiders: riders.length,
      hungarianCost: optimized.assignments.reduce(
        (sum, riderIndex, orderIndex) =>
          sum +
          (riderIndex < riders.length && Number.isFinite(eligibleCosts[orderIndex][riderIndex])
            ? eligibleCosts[orderIndex][riderIndex]
            : 0),
        0,
      ),
      greedyCost: score(baseline),
      greedyAssignments: baseline.assignments.filter(index => index >= 0).length,
    },
  });
});

app.post('/api/admin/orders/:id/assign', admin, async (req, res) => {
  const order = await Order.findById(req.params.id);

  if (!order || !['Pending', 'Assigned'].includes(order.status)) {
    fail(400, 'Order cannot be assigned now');
  }

  // Find Available Riders
  const filter = {
    role: 'rider',
    status: 'active',
    available: true,
  };

  if (req.body?.riderId) {
    filter._id = req.body.riderId;
  } else {
    filter._id = {
      $nin: order.rejectedBy,
    };
  }

  // Use Min Heap to find the most suitable rider
  const heap = new MinHeap();

  for (const rider of await User.find(filter)) {
    const load = await Order.countDocuments({
      rider: rider.id,
      status: {
        $nin: ['Pending', 'Delivered'],
      },
    });

    const km = dijkstra(rider.area, order.pickupArea)?.distance ?? Infinity;

    // Each active parcel counts like 2 extra km
    heap.push(rider, km + 2 * load);
  }

  if (!heap.size) {
    fail(404, 'No available rider');
  }

  // Assign the Best Rider
  order.rider = heap.pop().value._id;
  order.status = 'Assigned';

  await order.save();

  res.json({ ok: true });
});

//error handling middleware

app.use((err, req, res, next) => {
  const status =
    err.status ??
    (err.code === 11000 ? 409 : ['ValidationError', 'CastError'].includes(err.name) ? 400 : 500);

  if (status === 500) {
    console.error(err);
  }

  res.status(status).json({
    message:
      status === 409 ? 'Email already registered' : status === 500 ? 'Server error' : err.message,
  });
});

//database connection and server start

await mongoose.connect(MONGO_URI);

const httpServer = createServer(app);
attachRealtime(httpServer, { jwtSecret: JWT_SECRET, clientUrl: CLIENT_URL });
httpServer.listen(PORT, () => {
  console.log(`API on http://localhost:${PORT}`);
});
