# SwiftDrop
MERN parcel delivery system. Needs Node 18+ and MongoDB running locally.

## Run
    cd server && npm install && cp .env.example .env   # edit .env
    npm run seed && npm run dev
    # second terminal
    cd client && npm install && npm run dev            # http://localhost:5173

## Try the flow
1. Sign up as a customer and book a parcel.
2. Apply as a rider; log in as admin and approve.
3. Rider goes available; admin auto-assigns.
4. Rider accepts, picks up, starts transit, enters the customer's OTP.

## Algorithms (server/algorithms.js)
Dijkstra (route and fare), MinHeap (rider score = km to pickup + 2 x active parcels), merge sort (admin order list).

## Next modules
Leaflet map and OSRM, profile editing, notifications, rider document upload, detailed reports, admin OTP reset, login rate limiting, Lucide icons.
