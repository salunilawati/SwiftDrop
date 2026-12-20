import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { io } from 'socket.io-client';
import 'leaflet/dist/leaflet.css';

// Approximate centers for the supported Kathmandu delivery areas.
export const AREA_COORDINATES = {
  Baneshwor: [27.6917, 85.3378],
  Boudha: [27.7215, 85.3621],
  Chabahil: [27.7177, 85.3453],
  Gaushala: [27.7084, 85.3485],
  Jawalakhel: [27.6721, 85.3194],
  Kalanki: [27.6933, 85.2818],
  Kalimati: [27.6979, 85.3002],
  Koteshwor: [27.6782, 85.3497],
  Maharajgunj: [27.7368, 85.3306],
  'New Road': [27.7048, 85.3094],
  Putalisadak: [27.7071, 85.3242],
  Ratnapark: [27.7058, 85.3156],
  Thamel: [27.7151, 85.3123],
};

const markerIcon = (kind, letter) =>
  L.divIcon({
    className: `delivery-map-marker marker-${kind}`,
    html: `<span>${letter}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

const pickupIcon = markerIcon('pickup', 'P');
const dropIcon = markerIcon('drop', 'D');
const riderIcon = markerIcon('rider', 'R');

const pointPosition = (coordinates, area) =>
  coordinates && Number.isFinite(coordinates.lat) && Number.isFinite(coordinates.lng)
    ? [coordinates.lat, coordinates.lng]
    : AREA_COORDINATES[area];

function MapClick({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

function RecenterMap({ center }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center[0], center[1], map]);
  return null;
}

export function LocationPickerMap({ area, coordinates, onSelect, label }) {
  const center = pointPosition(coordinates, area) ?? [27.705, 85.32];
  const selectedIcon = label.toLowerCase().includes('drop') ? dropIcon : pickupIcon;

  return (
    <section className="location-picker" aria-label={`${label} map selection`}>
      <div className="location-picker-heading">
        <strong>Choose {label.toLowerCase()} on the map</strong>
        <span>{coordinates ? 'Pin selected' : 'Click the map to set a pin'}</span>
      </div>
      <MapContainer className="location-picker-map" center={center} zoom={13} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap center={center} />
        <MapClick onSelect={onSelect} />
        {coordinates && (
          <Marker position={center} icon={selectedIcon} title={`${label} pin`}>
            <Popup>{label} pin selected</Popup>
          </Marker>
        )}
      </MapContainer>
      <p className="map-note">
        The selected pin is saved with the order. The delivery area still determines the fare route.
      </p>
    </section>
  );
}

function FitRoute({ positions }) {
  const map = useMap();

  useEffect(() => {
    if (positions.length > 1) {
      map.fitBounds(L.latLngBounds(positions), { padding: [28, 28], maxZoom: 14 });
    }
  }, [map, positions]);

  return null;
}

export default function DeliveryMap({ order, riderArea }) {
  const pickup = pointPosition(order.pickupCoordinates, order.pickupArea);
  const dropoff = pointPosition(order.dropoffCoordinates, order.dropArea);
  const routeAreas = order.route?.length >= 2 ? order.route : [order.pickupArea, order.dropArea];
  const stops = routeAreas.map(area => AREA_COORDINATES[area]).filter(Boolean);
  if (stops.length >= 2 && pickup && dropoff) {
    stops[0] = pickup;
    stops[stops.length - 1] = dropoff;
  }
  const rider = AREA_COORDINATES[riderArea];
  const routeKey = stops.map(([lat, lng]) => `${lng},${lat}`).join(';');
  const [roadRoute, setRoadRoute] = useState([]);
  const [routeState, setRouteState] = useState('loading');
  const [livePosition, setLivePosition] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || !order._id) return undefined;
    const socket = io({ auth: { token } });
    socket.on('connect', () => socket.emit('order:watch', order._id));
    socket.on('delivery:location', ({ lat, lng }) => setLivePosition([lat, lng]));
    return () => socket.disconnect();
  }, [order._id]);

  useEffect(() => {
    if (stops.length < 2) {
      setRoadRoute([]);
      setRouteState('unavailable');
      return undefined;
    }

    const controller = new AbortController();
    setRouteState('loading');

    fetch(
      `https://router.project-osrm.org/route/v1/driving/${routeKey}?overview=full&geometries=geojson&steps=false`,
      {
        signal: controller.signal,
      },
    )
      .then(response => {
        if (!response.ok) throw new Error('Route request failed');
        return response.json();
      })
      .then(data => {
        const coordinates = data.code === 'Ok' ? data.routes?.[0]?.geometry?.coordinates : null;
        if (!coordinates?.length) throw new Error('No road route found');
        setRoadRoute(coordinates.map(([lng, lat]) => [lat, lng]));
        setRouteState('ready');
      })
      .catch(error => {
        if (error.name !== 'AbortError') {
          setRoadRoute([]);
          setRouteState('unavailable');
        }
      });

    return () => controller.abort();
  }, [routeKey, stops.length]);

  const positions = useMemo(
    () => [
      ...(roadRoute.length ? roadRoute : stops),
      ...(livePosition ? [livePosition] : rider ? [rider] : []),
    ],
    [roadRoute, stops, riderArea, livePosition],
  );

  if (!pickup || !dropoff) {
    return <p className="map-message">Map coordinates are not available for this delivery area.</p>;
  }

  return (
    <section className="delivery-map-section" aria-label="Delivery route map">
      <div className="delivery-map-heading">
        <div>
          <span className="detail-label">DELIVERY ROUTE</span>
          <strong>
            {order.pickupArea} to {order.dropArea}
          </strong>
        </div>
        <span className="map-route-status">
          {routeState === 'loading'
            ? 'Loading road route…'
            : routeState === 'ready'
              ? 'Road route'
              : 'Approximate route'}
        </span>
      </div>

      <MapContainer className="delivery-map" center={pickup} zoom={12} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={pickup} icon={pickupIcon} title="Pickup location">
          <Popup>
            Pickup: {order.pickupAddress}
            {!order.pickupCoordinates && ` · approximate area center: ${order.pickupArea}`}
          </Popup>
        </Marker>
        <Marker position={dropoff} icon={dropIcon} title="Drop-off location">
          <Popup>
            Drop-off: {order.dropAddress}
            {!order.dropoffCoordinates && ` · approximate area center: ${order.dropArea}`}
          </Popup>
        </Marker>
        {(livePosition || rider) && (
          <Marker
            position={livePosition ?? rider}
            icon={riderIcon}
            title={livePosition ? 'Rider live location' : 'Rider selected area'}
          >
            <Popup>
              {livePosition
                ? 'Rider live location'
                : `Rider selected area (approximate): ${riderArea}`}
            </Popup>
          </Marker>
        )}
        <Polyline
          positions={roadRoute.length ? roadRoute : [pickup, dropoff]}
          pathOptions={{
            color: '#315acb',
            weight: 5,
            opacity: 0.82,
            dashArray: routeState === 'ready' ? undefined : '8 9',
          }}
        />
        <FitRoute positions={positions.length > 1 ? positions : [pickup, dropoff]} />
      </MapContainer>

      <p className="map-note">
        Area-center pins are approximate.{' '}
        {livePosition ? 'Rider location is updating live.' : 'Waiting for live rider location.'}
      </p>
      {routeState === 'unavailable' && (
        <p className="map-message" role="status">
          Road routing is temporarily unavailable; showing a straight-line area route.
        </p>
      )}
    </section>
  );
}

export function OptimizedRouteMap({ stops = [], orders = [], currentPosition }) {
  const routePositions = stops
    .map(stop => {
      const order = orders.find(item => String(item._id) === String(stop.orderId));
      const coordinates =
        stop.type === 'pickup' ? order?.pickupCoordinates : order?.dropoffCoordinates;
      return pointPosition(coordinates, stop.area);
    })
    .filter(Boolean);
  const center = currentPosition ?? routePositions[0] ?? [27.705, 85.32];
  const allPositions = [...(currentPosition ? [currentPosition] : []), ...routePositions];

  if (!stops.length) {
    return <p className="map-message">There are no active stops to map.</p>;
  }

  return (
    <section className="delivery-map-section" aria-label="Suggested multi-order route map">
      <div className="delivery-map-heading">
        <div>
          <span className="detail-label">ROUTE PLAN</span>
          <strong>{stops.length} ordered stops</strong>
        </div>
        <span className="map-route-status">
          {currentPosition ? 'GPS location available' : 'Using area centers where needed'}
        </span>
      </div>
      <MapContainer className="delivery-map" center={center} zoom={12} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {routePositions.length > 1 && (
          <Polyline positions={routePositions} pathOptions={{ color: '#315acb', weight: 4 }} />
        )}
        {stops.map((stop, index) => {
          const position = routePositions[index];
          if (!position) return null;
          const order = orders.find(item => String(item._id) === String(stop.orderId));
          const stopIcon = markerIcon(stop.type, String(index + 1));
          const coordinates =
            stop.type === 'pickup' ? order?.pickupCoordinates : order?.dropoffCoordinates;
          return (
            <Marker key={`${stop.orderId}-${stop.type}`} position={position} icon={stopIcon}>
              <Popup>
                Stop {index + 1}: {stop.type} for {order?.receiverName ?? 'delivery'}
                {coordinates ? '' : ` · approximate center of ${stop.area}`}
              </Popup>
            </Marker>
          );
        })}
        {currentPosition && (
          <Marker position={currentPosition} icon={riderIcon} title="Your current GPS location">
            <Popup>Your current GPS location</Popup>
          </Marker>
        )}
        <FitRoute positions={allPositions} />
      </MapContainer>
      <p className="map-note">
        Numbered markers follow the optimized stop order. Area-center locations are approximate.
      </p>
    </section>
  );
}

export function AdminLiveMap({ orders = [], locations = {} }) {
  const mapPoints = orders.flatMap(order => {
    const pickup = pointPosition(order.pickupCoordinates, order.pickupArea);
    const dropoff = pointPosition(order.dropoffCoordinates, order.dropArea);
    const rider = locations[String(order._id)];
    return [pickup, dropoff, rider ? [rider.lat, rider.lng] : null].filter(Boolean);
  });
  const center = mapPoints[0] ?? [27.705, 85.32];

  return (
    <section className="delivery-map-section" aria-label="Admin live delivery map">
      <MapContainer
        className="delivery-map admin-live-map"
        center={center}
        zoom={12}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {orders.map(order => {
          const pickup = pointPosition(order.pickupCoordinates, order.pickupArea);
          const dropoff = pointPosition(order.dropoffCoordinates, order.dropArea);
          const rider = locations[String(order._id)];
          return (
            <Fragment key={order._id}>
              {pickup && (
                <Marker position={pickup} icon={pickupIcon}>
                  <Popup>
                    Order {String(order._id).slice(-7)} pickup: {order.pickupAddress}
                    {!order.pickupCoordinates && ' · approximate area center'}
                  </Popup>
                </Marker>
              )}
              {dropoff && (
                <Marker position={dropoff} icon={dropIcon}>
                  <Popup>
                    Order {String(order._id).slice(-7)} drop-off: {order.dropAddress}
                    {!order.dropoffCoordinates && ' · approximate area center'}
                  </Popup>
                </Marker>
              )}
              {rider && (
                <Marker position={[rider.lat, rider.lng]} icon={riderIcon}>
                  <Popup>
                    Rider GPS · order {String(order._id).slice(-7)} · {order.rider?.name ?? 'Rider'}{' '}
                    · {order.status}
                  </Popup>
                </Marker>
              )}
            </Fragment>
          );
        })}
        <FitRoute positions={mapPoints} />
      </MapContainer>
      <p className="map-note">
        Rider markers appear only after GPS coordinates arrive. Orders without saved pins use
        approximate area centers.
      </p>
    </section>
  );
}

export function RiderAreaMap({ area }) {
  const position = AREA_COORDINATES[area] ?? [27.705, 85.32];

  return (
    <section className="delivery-map-section" aria-label="Rider area map">
      <div className="delivery-map-heading">
        <div>
          <span className="detail-label">YOUR CURRENT AREA</span>
          <strong>{area || 'Kathmandu'}</strong>
        </div>
        <span className="map-route-status">Approximate area</span>
      </div>
      <MapContainer className="delivery-map" center={position} zoom={13} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={position} icon={riderIcon} title="Rider's selected area">
          <Popup>Rider's selected area (approximate): {area || 'Kathmandu'}</Popup>
        </Marker>
      </MapContainer>
      <p className="map-note">
        This pin marks the center of your selected area. Live GPS tracking is not enabled.
      </p>
    </section>
  );
}
