# SwiftDrop

SwiftDrop is a MERN parcel delivery app for customers, riders, and administrators. The existing MongoDB database and dashboards remain in use.

## Requirements

- Node.js 18 or newer
- MongoDB

## Run locally

1. Copy `server/.env.example` to `server/.env` and set `MONGO_URI` and a private `JWT_SECRET`.
2. In one terminal, run `cd server`, `npm install`, `npm run seed`, then `npm run dev`.
3. In another terminal, run `cd client`, `npm install`, then `npm run dev`.
4. Open `http://localhost:5173`. Vite proxies API and Socket.IO traffic to port 5000.

Do not commit `.env` or use the example signing key outside local development.

## Delivery workflow

1. A customer registers, books a parcel, sees the quote and delivery OTP, and can cancel before pickup.
2. A rider applies and waits for an administrator to approve the account.
3. An approved rider goes available. An administrator can assign an order manually, use the existing single-order greedy assignment, or batch-assign up to 50 pending orders.
4. The rider accepts, picks up, and starts transit. At delivery, the rider verifies the customer OTP.
5. For COD deliveries, the rider records the cash collection and an administrator records its remittance.

## Main modules

- `server/server.js`: REST routes, authentication, order lifecycle, rider and admin operations.
- `server/models.js`: MongoDB User and Order schemas. Payment and cancellation fields are additive; existing records do not require them.
- `server/algorithms.js`: Dijkstra and MinHeap for the existing road graph, merge sort for admin orders, plus Hungarian and greedy batch assignment.
- `server/routeOptimizer.js`: nearest-neighbor stop order and 2-opt improvements, while preserving pickup-before-dropoff.
- `server/realtime.js`: JWT-authenticated Socket.IO, authorized order rooms, and rider location broadcasts.
- `client/src/dashboards.jsx`: customer, rider, and admin dashboards.
- `client/src/DeliveryMap.jsx`: Leaflet maps with area-center fallbacks and live rider location.

## Assignment and routing behavior

Batch assignment matches distinct riders to pending orders using the cost `distance to pickup + 2 × active order load`. Rejected riders are excluded. The API returns a greedy baseline score for the same order and rider dataset. Each rider receives at most one order per batch; remaining orders stay pending.

The rider itinerary uses the app's approximate Kathmandu road graph. Nearest-neighbor picks the next eligible stop, then 2-opt considers route reversals that keep every pickup before its dropoff. This itinerary is a planning suggestion; the existing per-order status actions still control delivery progress.

## Location and map limitations

Live rider tracking requires the rider to grant browser geolocation permission. Production browser geolocation generally requires HTTPS. Customers can see a rider location only for their own order. Approximate area-center pins remain available when location permission is unavailable. Area coordinates and the backend road graph are illustrative, not surveyed navigation data. OSRM is used separately to draw road geometry on the map and can be unavailable.

## Security and operations

- Login allows eight attempts per 15-minute process-local rate-limit window. Use a shared rate-limit store when running multiple server instances.
- OTPs are omitted from normal Mongoose query results. Customers see only their own order code; riders verify it, and administrators can reset a lock without reading the code.
- Socket.IO connections require a valid JWT. Room membership is checked against order ownership or rider assignment.
- COD amounts must match the delivery total before they can be marked collected. Outstanding rider cash is collected amount minus recorded remittance.

## Tests

Run `cd server && npm test` for assignment, routing, validation, OTP policy, schema, rate-limit, and Socket.IO authorization tests. Run `cd client && npm run build` to verify the production frontend bundle.
