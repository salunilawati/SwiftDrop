
import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';


// ==========================================
// AXIOS API CONFIGURATION
// ==========================================

export const api = axios.create({
  baseURL: '/api'
});


// Automatically Attach JWT Token to Requests
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});


// ==========================================
// ERROR HANDLING
// ==========================================

// Execute API Function and Handle Errors
export const run = async fn => {
  try {
    await fn();
  } catch (e) {
    alert(
      e.response?.data?.message ?? 'Cannot reach the server'
    );
  }
};


// ==========================================
// CUSTOM HOOKS
// ==========================================

// Fetch Data and Automatically Refresh Every 5 Seconds
export function useData(url) {
  const [data, setData] = useState(null);

  const load = useCallback(() => {
    return api.get(url)
      .then(r => setData(r.data))
      .catch(() => {});
  }, [url]);

  useEffect(() => {
    load();

    const t = setInterval(load, 5000);

    return () => clearInterval(t);
  }, [load]);

  return [data, load];
}


// Fetch Available Delivery Areas
export function useAreas() {
  const [areas, set] = useState([]);

  useEffect(() => {
    api.get('/areas')
      .then(r => set(r.data))
      .catch(() => {});
  }, []);

  return areas;
}


// ==========================================
// REUSABLE FORM COMPONENT
// ==========================================

export function Form({ fields, button, onSubmit }) {

  // Handle Form Submission
  const submit = e => {
    e.preventDefault();

    const f = e.target;

    run(() =>
      onSubmit(
        Object.fromEntries(new FormData(f)),
        f
      )
    );
  };


  return (
    <form onSubmit={submit}>

      {fields.map(([name, label, type = 'text']) => (

        <label key={name}>
          {label}

          {Array.isArray(type) ? (

            <select name={name} required>
              {type.map(o => (
                <option key={o}>{o}</option>
              ))}
            </select>

          ) : (

            <input
              name={name}
              type={type}
              step="any"
              required={name !== 'description'}
            />

          )}

        </label>

      ))}

      <button>{button}</button>

    </form>
  );
}


// ==========================================
// ORDER STATUS TRACKING
// ==========================================

const STEPS = [
  'Pending',
  'Assigned',
  'Accepted',
  'Picked Up',
  'In Transit',
  'Delivered'
];


// ==========================================
// REUSABLE ORDER CARD COMPONENT
// ==========================================

export function OrderCard({ o, children }) {

  return (
    <article>

      {/* Delivery Route */}
      <h3>
        {o.pickupArea} to {o.dropArea}
      </h3>


      {/* Parcel Information */}
      <p>
        {o.parcelType},
        {o.weight} kg,
        {o.distance} km,
        Rs {o.fare}
      </p>


      {/* Order Status Tracking */}
      <ol className="track">

        {STEPS.map((s, i) => (

          <li
            key={s}
            className={
              i <= STEPS.indexOf(o.status) ? 'on' : ''
            }
          >
            {s}
          </li>

        ))}

      </ol>


      {/* Pickup and Delivery Information */}
      <p>
        Pickup: {o.pickupAddress}
        ({o.senderName}, {o.senderPhone})

        <br />

        Drop: {o.dropAddress}
        ({o.receiverName}, {o.receiverPhone})

        <br />

        Route: {o.route.join(', ')}
      </p>


      {/* Additional Actions or Buttons */}
      {children}

    </article>
  );
}
