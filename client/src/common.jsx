import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';

// ==========================================
// AXIOS API CONFIGURATION
// ==========================================

export const api = axios.create({
  baseURL: '/api',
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
    alert(e.response?.data?.message ?? 'Cannot reach the server');
  }
};

// ==========================================
// CUSTOM HOOKS
// ==========================================

// Fetch Data and Automatically Refresh Every 5 Seconds
export function useData(url) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    return api
      .get(url)
      .then(r => {
        setData(r.data);
        setError('');
      })
      .catch(e => {
        setError(
          e.response?.data?.message ??
            'Cannot reach the server. Check that the backend is running, then retry.',
        );
      });
  }, [url]);

  useEffect(() => {
    load();

    const t = setInterval(load, 5000);

    return () => clearInterval(t);
  }, [load]);

  return [data, load, error];
}

// Fetch Available Delivery Areas
export function useAreas() {
  const [areas, set] = useState([]);

  useEffect(() => {
    api
      .get('/areas')
      .then(r => set(r.data))
      .catch(() => {});
  }, []);

  return areas;
}

export async function prepareProfilePicture(file) {
  if (!file) return null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Choose an image smaller than 5 MB.');
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const profilePicture = canvas.toDataURL('image/webp', 0.82);
  if (profilePicture.length > 100_000) throw new Error('Image could not be compressed enough.');
  return profilePicture;
}

export async function updateProfilePicture(file) {
  if (!file) return null;
  const profilePicture = await prepareProfilePicture(file);
  const { data: updatedUser } = await api.patch('/profile', { profilePicture });
  localStorage.setItem('user', JSON.stringify(updatedUser));
  return updatedUser;
}

export function ProfileAvatar({ user, className = '' }) {
  const initials = (user?.name ?? 'User')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <span
      className={`profile-avatar ${className}`}
      role="img"
      aria-label={`${user?.name ?? 'User'} profile picture`}
    >
      {user?.profilePicture ? (
        <img src={user.profilePicture} alt="" />
      ) : (
        <span aria-hidden="true">{initials || 'U'}</span>
      )}
    </span>
  );
}

// ==========================================
// REUSABLE FORM COMPONENT
// ==========================================

export function Form({ fields, button, onSubmit }) {
  // Handle Form Submission
  const submit = e => {
    e.preventDefault();

    const f = e.target;

    run(() => onSubmit(Object.fromEntries(new FormData(f)), f));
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
            <input name={name} type={type} step="any" required={name !== 'description'} />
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

const STEPS = ['Pending', 'Assigned', 'Accepted', 'Picked Up', 'In Transit', 'Delivered'];

// ==========================================
// REUSABLE ORDER CARD COMPONENT
// ==========================================

export function OrderCard({ o, children }) {
  const activeStep = STEPS.indexOf(o.status);
  const statusClass = (o.status ?? 'unknown').toLowerCase().replaceAll(' ', '-');

  return (
    <article className="order-card">
      <div className="order-heading">
        <div>
          <p className="order-id">
            ORDER{' '}
            {String(o._id ?? '')
              .slice(-8)
              .toUpperCase()}
          </p>
          <p className="eyebrow">
            {o.parcelType} · {o.weight} kg
          </p>
          <h3>
            {o.pickupArea} <span aria-hidden="true">→</span> {o.dropArea}
          </h3>
        </div>
        <span className={`status-badge status-${statusClass}`}>{o.status}</span>
      </div>

      {/* Parcel Information */}
      <p className="order-meta">
        {o.distance} km <span>·</span> Rs {o.fare}
      </p>

      {/* Order Status Tracking */}
      {o.status === 'Cancelled' ? (
        <p className="cancelled-notice">This delivery was cancelled.</p>
      ) : (
        <ol className="track" aria-label={`Delivery progress: ${o.status}`}>
          {STEPS.map((s, i) => (
            <li
              key={s}
              className={`${i <= activeStep ? 'on' : ''} ${i === activeStep ? 'current' : ''}`}
              aria-current={i === activeStep ? 'step' : undefined}
            >
              {s}
            </li>
          ))}
        </ol>
      )}

      {/* Pickup and Delivery Information */}
      <div className="order-details">
        <div className="location-block location-pickup">
          <span className="detail-label">PICKUP LOCATION</span>
          <strong>{o.pickupArea?.trim() || 'Area not provided'}</strong>
          <span className="location-address">
            {o.pickupAddress?.trim() || 'Address not provided'}
          </span>
          <span>
            {o.senderName?.trim() || 'Sender not provided'} ·{' '}
            {o.senderPhone?.trim() || 'Phone not provided'}
          </span>
        </div>
        <div className="location-block location-dropoff">
          <span className="detail-label">DELIVERY LOCATION</span>
          <strong>{o.dropArea?.trim() || 'Area not provided'}</strong>
          <span className="location-address">
            {o.dropAddress?.trim() || 'Address not provided'}
          </span>
          <span>
            {o.receiverName?.trim() || 'Recipient not provided'} ·{' '}
            {o.receiverPhone?.trim() || 'Phone not provided'}
          </span>
        </div>
      </div>
      <p className="route-summary">Route: {o.route?.join(' · ') || 'Route unavailable'}</p>

      {/* Additional Actions or Buttons */}
      {children}
    </article>
  );
}
