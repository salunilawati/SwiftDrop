import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Order, User } from './models.js';

export function attachRealtime(
  httpServer,
  { jwtSecret, clientUrl, UserModel = User, OrderModel = Order },
) {
  const io = new Server(httpServer, {
    cors: { origin: clientUrl, methods: ['GET', 'POST'] },
  });
  const latestLocations = new Map();

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const { id } = jwt.verify(token, jwtSecret);
      const user = await UserModel.findById(id).select('role status');
      if (!user || user.status !== 'active') return next(new Error('Unauthorized'));
      socket.data.user = { id: String(user._id), role: user.role };
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', socket => {
    socket.on('order:watch', async (orderId, acknowledge = () => {}) => {
      if (typeof orderId !== 'string' || orderId.length > 64) return acknowledge({ ok: false });
      try {
        const order = await OrderModel.findById(orderId).select('customer rider status');
        if (!order) return acknowledge({ ok: false });
        const { id, role } = socket.data.user;
        const allowed = role === 'admin' || (role === 'customer' && String(order.customer) === id);
        if (!allowed) return acknowledge({ ok: false });
        socket.join(`order:${orderId}`);
        const latestLocation = latestLocations.get(orderId);
        if (latestLocation) socket.emit('delivery:location', latestLocation);
        acknowledge({ ok: true });
      } catch {
        acknowledge({ ok: false });
      }
    });

    socket.on('rider:location', async (coordinates, acknowledge = () => {}) => {
      const { id, role } = socket.data.user;
      const { lat, lng } = coordinates ?? {};
      if (
        role !== 'rider' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return acknowledge({ ok: false });
      }
      const now = Date.now();
      if (now - (socket.data.lastLocationAt ?? 0) < 2000) {
        return acknowledge({ ok: false, reason: 'rate_limited' });
      }
      socket.data.lastLocationAt = now;
      try {
        const orders = await OrderModel.find({
          rider: id,
          status: { $in: ['Assigned', 'Accepted', 'Picked Up', 'In Transit'] },
        }).select('_id');
        for (const order of orders) {
          const orderId = String(order._id);
          const update = { orderId, riderId: id, lat, lng, updatedAt: new Date().toISOString() };
          latestLocations.set(orderId, update);
          io.to(`order:${orderId}`).emit('delivery:location', update);
        }
        acknowledge({ ok: true, activeOrders: orders.length });
      } catch {
        acknowledge({ ok: false });
      }
    });
  });

  return io;
}
