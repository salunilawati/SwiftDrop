
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomInt } from 'crypto';

import { User, Order } from './models.js';
import { MinHeap, AREAS, dijkstra, mergeSort } from './algorithms.js';


// Environment Variables
const {
  MONGO_URI,
  JWT_SECRET,
  CLIENT_URL,
  PORT = 5000
} = process.env;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is missing in .env');
}


// Express App Configuration
const app = express();

app.use(
  cors({ origin: CLIENT_URL }),
  express.json({ limit: '20kb' })
);


// Helper Functions
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};

const pick = (body = {}, keys) => {
  return Object.fromEntries(
    keys.split(' ').map(k => [k, body[k]])
  );
};


// Authentication Middleware
const auth = (role, activeOnly = true) => async (req, res, next) => {
  let id;

  try {
    id = jwt.verify(
      req.headers.authorization?.split(' ')[1],
      JWT_SECRET
    ).id;
  } catch {
    fail(401, 'Please log in again');
  }

  req.user = await User.findById(id);

  if (!req.user || req.user.role !== role) {
    fail(403, 'Not allowed');
  }

  if (activeOnly && req.user.status !== 'active') {
    fail(403, 'Account is not active');
  }

  next();
};


// Registration Function
async function register(body, extra) {
  const data = pick(body, 'name email phone');
  const password = String(body?.password ?? '');

  if (password.length < 8) {
    fail(400, 'Password needs at least 8 characters');
  }

  await User.create({
    ...data,
    ...extra,
    password: await bcrypt.hash(password, 10)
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
app.post('/api/register', async (req, res) => {
  await register(req.body, {
    role: 'customer'
  });

  res.status(201).json({ ok: true });
});


// Rider Application
app.post('/api/apply', async (req, res) => {
  const { area, vehicle, license } = req.body ?? {};

  if (!AREAS.includes(area) || !vehicle || !license) {
    fail(400, 'Area, vehicle and license number are required');
  }

  await register(req.body, {
    role: 'rider',
    status: 'pending',
    area,
    vehicle: String(vehicle),
    license: String(license)
  });

  res.status(201).json({ ok: true });
});


// User Login
app.post('/api/login', async (req, res) => {
  const user = await User.findOne({
    email: String(req.body?.email).toLowerCase()
  }).select('+password');

  if (
    !user ||
    !(await bcrypt.compare(String(req.body?.password), user.password))
  ) {
    fail(401, 'Wrong email or password');
  }

  if (user.role === 'customer' && user.status !== 'active') {
    fail(403, 'Account suspended');
  }

  res.json({
    token: jwt.sign(
      { id: user.id },
      JWT_SECRET,
      { expiresIn: '1d' }
    ),

    user: {
      name: user.name,
      role: user.role
    }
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

    fare: Math.round(
      60 +
      20 * route.distance +
      15 * Math.max(0, kg - 1)
    )
  };
};


// ==========================================
// CUSTOMER ROUTES
// ==========================================

// Get Delivery Quote
app.post('/api/quote', auth('customer'), (req, res) => {
  res.json(quote(req.body ?? {}));
});


// Create New Delivery Order
app.post('/api/orders', auth('customer'), async (req, res) => {
  const data = pick(
    req.body,
    'senderName senderPhone receiverName receiverPhone pickupArea pickupAddress dropArea dropAddress parcelType description weight'
  );

  const order = await Order.create({
    ...data,
    ...quote(data),

    customer: req.user.id,

    otp: String(randomInt(100000, 1000000))
  });

  res.status(201).json(order);
});


// Get Customer Orders
app.get('/api/orders', auth('customer'), async (req, res) => {
  res.json(
    await Order.find({
      customer: req.user.id
    })
      .sort('-createdAt')
      .populate('rider', 'name phone')
  );
});


// ==========================================
// RIDER ROUTES
// ==========================================

// Get Rider Profile and Assigned Orders
app.get('/api/rider', auth('rider', false), async (req, res) => {
  const orders = req.user.status === 'active'
    ? await Order.find({ rider: req.user.id })
        .select('-otp')
        .sort('-createdAt')
    : [];

  res.json({
    profile: req.user,
    orders
  });
});


// Update Rider Availability and Area
app.patch('/api/rider', auth('rider'), async (req, res) => {
  const { available, area } = req.body ?? {};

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
  transit: ['Picked Up', 'In Transit']
};


// Rider Order Actions
app.post('/api/rider/orders/:id/:action', auth('rider'), async (req, res) => {
  const { id, action } = req.params;

  const mine = {
    _id: id,
    rider: req.user.id
  };

  let done;


  // Reject Assigned Order
  if (action === 'reject') {
    done = await Order.findOneAndUpdate(
      {
        ...mine,
        status: 'Assigned'
      },
      {
        status: 'Pending',

        $unset: {
          rider: 1
        },

        $push: {
          rejectedBy: req.user.id
        }
      }
    );
  }


  // Verify OTP and Complete Delivery
  else if (action === 'deliver') {

    // Count the attempt first so parallel guesses cannot pass the limit
    const order = await Order.findOneAndUpdate(
      {
        ...mine,
        status: 'In Transit',
        otpTries: { $lt: 5 }
      },
      {
        $inc: {
          otpTries: 1
        }
      }
    );

    if (!order) {
      fail(400, 'Not ready for delivery, or too many wrong codes. Contact admin.');
    }

    if (String(req.body?.otp) !== order.otp) {
      fail(400, 'Wrong OTP');
    }

    order.status = 'Delivered';
    order.deliveredAt = new Date();

    done = await order.save();
  }


  // Accept, Pickup or Start Transit
  else if (Object.hasOwn(steps, action)) {
    const [from, to] = steps[action];

    done = await Order.findOneAndUpdate(
      {
        ...mine,
        status: from
      },
      {
        status: to
      }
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
      role: { $ne: 'admin' }
    }),

    Order.find()
      .select('-otp')
      .populate('rider customer', 'name')
  ]);


  // Sorting Options
  const by = {
    date: (a, b) => b.createdAt - a.createdAt,
    distance: (a, b) => a.distance - b.distance,
    fare: (a, b) => b.fare - a.fare
  };


  res.json({
    users,

    orders: mergeSort(
      found,
      by[req.query.sort] ?? by.date
    ),

    revenue: found
      .filter(o => o.status === 'Delivered')
      .reduce((s, o) => s + o.fare, 0)
  });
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
      role: { $ne: 'admin' }
    },
    {
      status,

      ...(status !== 'active' && {
        available: false
      })
    }
  );

  res.json({ ok: true });
});


// Assign Rider to Delivery Order
app.post('/api/admin/orders/:id/assign', admin, async (req, res) => {
  const order = await Order.findById(req.params.id);

  if (!order || !['Pending', 'Assigned'].includes(order.status)) {
    fail(400, 'Order cannot be assigned now');
  }


  // Find Available Riders
  const filter = {
    role: 'rider',
    status: 'active',
    available: true
  };

  if (req.body?.riderId) {
    filter._id = req.body.riderId;
  } else {
    filter._id = {
      $nin: order.rejectedBy
    };
  }


  // Use Min Heap to find the most suitable rider
  const heap = new MinHeap();

  for (const rider of await User.find(filter)) {

    const load = await Order.countDocuments({
      rider: rider.id,
      status: {
        $nin: ['Pending', 'Delivered']
      }
    });

    const km = dijkstra(
      rider.area,
      order.pickupArea
    )?.distance ?? Infinity;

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
  const status = err.status ??
    (
      err.code === 11000
        ? 409
        : ['ValidationError', 'CastError'].includes(err.name)
          ? 400
          : 500
    );

  if (status === 500) {
    console.error(err);
  }

  res.status(status).json({
    message:
      status === 409
        ? 'Email already registered'
        : status === 500
          ? 'Server error'
          : err.message
  });
});


//database connection and server start

await mongoose.connect(MONGO_URI);

app.listen(PORT, () => {
  console.log(`API on http://localhost:${PORT}`);
});
