// ==========================================
// IMPORTS
// ==========================================

import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  MapPinned,
  PackageCheck,
  PackagePlus,
  Route,
  X,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { io } from 'socket.io-client';
import DeliveryMap, {
  AdminLiveMap,
  LocationPickerMap,
  OptimizedRouteMap,
  RiderAreaMap,
} from './DeliveryMap.jsx';

import {
  api,
  run,
  useData,
  useAreas,
  Form,
  OrderCard,
  ProfileAvatar,
  updateProfilePicture,
} from './common.jsx';

const customerMenu = [
  { id: 'new-delivery', label: 'New delivery', detail: 'Book a pickup', Icon: PackagePlus },
  {
    id: 'your-deliveries',
    label: 'Your deliveries',
    detail: 'Track parcel status',
    Icon: PackageCheck,
  },
  { id: 'customer-profile', label: 'Profile', detail: 'Your account details', Icon: UserRound },
];

const riderMenu = [
  {
    id: 'rider-availability',
    label: 'Availability',
    detail: 'Status and service area',
    Icon: UserRound,
  },
  { id: 'rider-route', label: 'Route plan', detail: 'Suggested stops', Icon: Route },
  {
    id: 'rider-assignments',
    label: 'Assignments',
    detail: 'Jobs and history',
    Icon: ClipboardList,
  },
  { id: 'rider-profile', label: 'Profile', detail: 'Your rider details', Icon: UserRound },
];

const pendingRiderMenu = [
  {
    id: 'rider-application',
    label: 'Application',
    detail: 'Application status',
    Icon: UserRound,
  },
];

const adminMenu = [
  {
    id: 'admin-overview',
    label: 'Overview',
    detail: 'Operations summary',
    Icon: LayoutDashboard,
  },
  { id: 'admin-people', label: 'People', detail: 'Customers and riders', Icon: UsersRound },
  { id: 'admin-orders', label: 'Orders', detail: 'Delivery management', Icon: ClipboardList },
  {
    id: 'admin-tracking',
    label: 'Live tracking',
    detail: 'Active rider locations',
    Icon: MapPinned,
  },
  { id: 'admin-reports', label: 'Reports', detail: 'Delivery performance', Icon: LayoutDashboard },
];

function ProfileFields({ fields }) {
  return (
    <dl className="profile-fields">
      {fields.map(([label, value, note]) => (
        <div className="profile-field" key={label}>
          <dt>{label}</dt>
          <dd>
            <span>{value || 'Not provided'}</span>
            {note && <small>{note}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ProfileEditor({ user, fields, onPictureChange, onSaveProfile, editableName = false, singleEditPhoto = false, onSaveSettings, settings, areas = [] }) {
  const [editing, setEditing] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [draftSettings, setDraftSettings] = useState(settings ?? {});
  const [nameDraft, setNameDraft] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeError, setNoticeError] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!editing) return undefined;
    const warn = event => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [editing]);

  const cancel = () => {
    setFile(null);
    setNameDraft(user?.name ?? '');
    setDraftSettings(settings ?? {});
    setEditing(false);
    setNotice('');
  };

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      if (file) {
        const updatedUser = await updateProfilePicture(file);
        if (updatedUser) onPictureChange?.(updatedUser);
      }
      if (editableName && nameDraft.trim() !== user.name) {
        const updatedUser = await onSaveProfile?.({ name: nameDraft.trim() });
        if (updatedUser) onPictureChange?.(updatedUser);
      }
      const changedSettings = settings && Object.keys(settings).some(key => settings[key] !== draftSettings[key]);
      if (changedSettings) await onSaveSettings?.(draftSettings);
      setEditing(false);
      setFile(null);
      setNotice('Profile changes saved.');
      setNoticeError(false);
    } catch (error) {
      setNotice(error.response?.data?.message ?? error.message ?? 'Could not save profile changes.');
      setNoticeError(true);
    } finally {
      setSaving(false);
    }
  };

  const shownUser = preview ? { ...user, profilePicture: preview } : user;
  const settingsChanged = settings && Object.keys(settings).some(key => settings[key] !== draftSettings[key]);
  const isDirty = Boolean(file) || (editableName && nameDraft.trim() !== user?.name) || Boolean(settingsChanged);

  return (
    <div className="profile-card">
      {(!editing || !singleEditPhoto) && <div className="profile-summary">
        <ProfileAvatar user={user} className="profile-avatar-large" />
        {!editing && <ProfileFields fields={fields} />}
      </div>}
      {editing ? (
        <form className="profile-edit-form" onSubmit={save}>
          <section className="profile-edit-photo" aria-label="Profile photo">
            <p className="profile-section-label">PROFILE PHOTO</p>
            <div className="profile-edit-photo-row">
              <ProfileAvatar user={shownUser} className="profile-avatar-large" />
              <label className="profile-file-button">
                Choose File
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={event => setFile(event.currentTarget.files?.[0] ?? null)}
                />
              </label>
              <span className="profile-file-name">{file?.name ?? 'JPG, PNG or WebP · up to 5 MB'}</span>
            </div>
          </section>
          {editableName ? (
            <div className="profile-edit-fields">
              <label>
                Full name
                <input value={nameDraft} maxLength={100} onChange={event => setNameDraft(event.target.value)} required />
              </label>
              <ProfileFields fields={fields.filter(([label]) => label !== 'Full name')} />
            </div>
          ) : <ProfileFields fields={fields} />}
          {settings && (
            <section className="profile-edit-settings">
              <p className="profile-section-label">RIDER SETTINGS</p>
              <label>
                Availability
                <select
                  value={draftSettings.available ? 'Available' : 'Unavailable'}
                  onChange={event => setDraftSettings(current => ({ ...current, available: event.target.value === 'Available' }))}
                  disabled={!user || user.status !== 'active'}
                >
                  <option>Available</option>
                  <option>Unavailable</option>
                </select>
              </label>
              <label>
                Service area
                <select
                  value={draftSettings.area ?? ''}
                  onChange={event => setDraftSettings(current => ({ ...current, area: event.target.value }))}
                  disabled={!user || user.status !== 'active' || !areas.length}
                >
                  {!areas.length && <option value="">Areas unavailable</option>}
                  {areas.map(area => <option key={area}>{area}</option>)}
                </select>
              </label>
            </section>
          )}
          <div className="profile-edit-actions">
            <button type="submit" disabled={saving || !isDirty || (editableName && !nameDraft.trim())}>{saving ? 'Saving…' : 'Save Changes'}</button>
            <button type="button" className="button-secondary" disabled={saving} onClick={cancel}>Cancel</button>
          </div>
        </form>
      ) : (
        <button type="button" className="button-secondary profile-edit-trigger" onClick={() => {
          setNameDraft(user?.name ?? '');
          setDraftSettings(settings ?? {});
          setEditing(true);
        }}>Edit Profile</button>
      )}
      {notice && <p className={`form-message ${noticeError ? 'error' : 'success'}`} role={noticeError ? 'alert' : 'status'}>{notice}</p>}
    </div>
  );
}

function DashboardShell({ title, items, children, onLogout, profilePath }) {
  const location = useLocation();
  const navigate = useNavigate();
  const dashboardPath = profilePath?.replace(/\/profile$/, '');
  const requestedPage = location.state?.activePage;
  const initialPage =
    profilePath && location.pathname === profilePath
      ? items.at(-1)?.id
      : items.some(item => item.id === requestedPage)
        ? requestedPage
        : items[0]?.id;
  const [activePage, setActivePage] = useState(initialPage);
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarItem = ({ id, label, detail, Icon }) => {
    if (profilePath && id === items.at(-1)?.id) {
      return (
        <Link
          className="dashboard-sidebar-link"
          key={id}
          to={profilePath}
          aria-current={activePage === id ? 'page' : undefined}
          onClick={() => setMobileOpen(false)}
        >
          <span className="dashboard-sidebar-icon" aria-hidden="true">
            <Icon size={18} strokeWidth={1.8} />
          </span>
          <span className="dashboard-sidebar-copy">
            <strong>{label}</strong>
            <small>{detail}</small>
          </span>
        </Link>
      );
    }

    return (
      <button
        type="button"
        className="dashboard-sidebar-link"
        key={id}
        aria-current={activePage === id ? 'page' : undefined}
        onClick={() => {
          setMobileOpen(false);

          if (profilePath && location.pathname === profilePath && dashboardPath) {
            navigate(dashboardPath, { state: { activePage: id } });
            return;
          }

          setActivePage(id);
        }}
      >
        <span className="dashboard-sidebar-icon" aria-hidden="true">
          <Icon size={18} strokeWidth={1.8} />
        </span>
        <span className="dashboard-sidebar-copy">
          <strong>{label}</strong>
          <small>{detail}</small>
        </span>
      </button>
    );
  };

  return (
    <div className="dashboard-shell">
      <aside className={`dashboard-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="dashboard-sidebar-heading">
          <div>
            <span className="dashboard-sidebar-kicker">SWIFTDROP</span>
            <h2>{title}</h2>
          </div>
          <button
            type="button"
            className="dashboard-sidebar-toggle"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close dashboard menu' : 'Open dashboard menu'}
            onClick={() => setMobileOpen(open => !open)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            <span>{mobileOpen ? 'Close' : 'Menu'}</span>
          </button>
        </div>
        <nav className="dashboard-sidebar-nav" aria-label={`${title} navigation`}>
          {items.map(sidebarItem)}
        </nav>
        {onLogout && (
          <div className="dashboard-sidebar-footer">
            <button type="button" className="dashboard-sidebar-link" onClick={onLogout}>
              <span className="dashboard-sidebar-icon" aria-hidden="true">
                <LogOut size={18} strokeWidth={1.8} />
              </span>
              <span className="dashboard-sidebar-copy">
                <strong>Log out</strong>
              </span>
            </button>
          </div>
        )}
      </aside>
      <div className="dashboard-content">
        {typeof children === 'function' ? children(activePage) : children}
      </div>
    </div>
  );
}

// ==========================================
// CUSTOMER DASHBOARD
// ==========================================

export function Customer({ onLogout }) {
  const [orders, load] = useData('/orders');
  const areas = useAreas();

  const cancel = o =>
    run(async () => {
      if (!confirm('Cancel this delivery request?')) return;
      await api.post(`/orders/${o._id}/cancel`, {});
      await load();
    });

  return (
    <DashboardShell title="Customer" items={customerMenu} onLogout={onLogout} profilePath="/customer/profile">
      {page => (
        <>
          {page === 'new-delivery' && (
            <>
              <section className="page-intro">
                <p className="eyebrow">CUSTOMER DASHBOARD</p>
                <h2>Send a parcel</h2>
                <p>Book a pickup, review the delivery fare, and follow every update here.</p>
              </section>
              <BookingWizard areas={areas} onBooked={load} />
            </>
          )}

          {page === 'your-deliveries' && (
            <>
              <div className="section-heading" id="your-deliveries">
                <div>
                  <p className="eyebrow">YOUR ACTIVITY</p>
                  <h2>Your deliveries</h2>
                </div>
                {orders && <span className="count-pill">{orders.length} total</span>}
              </div>

              {orders?.length === 0 && (
                <div className="empty-state">
                  <span className="empty-icon" aria-hidden="true">
                    ↗
                  </span>
                  <h3>Your first delivery starts here</h3>
                  <p>
                    Once you book a parcel, its latest status and delivery details will show up
                    here.
                  </p>
                </div>
              )}

              {orders?.map(o => (
                <OrderCard key={o._id} o={o}>
                  {o.paymentMethod && (
                    <p className="payment-line">
                      Payment: {o.paymentMethod === 'COD' ? 'Cash on delivery' : o.paymentMethod} ·{' '}
                      {o.paymentStatus}
                    </p>
                  )}

                  {o.rider && (
                    <p className="rider-contact">
                      <span className="detail-label">YOUR RIDER</span>
                      Rider: {o.rider.name}, {o.rider.phone}
                    </p>
                  )}

                  {o.rider && ['Picked Up', 'In Transit'].includes(o.status) && (
                    <DeliveryMap order={o} />
                  )}

                  {!['Delivered', 'Cancelled'].includes(o.status) && (
                    <div className="otp">
                      <span className="detail-label">DELIVERY CODE</span>
                      <b>{o.otp}</b>
                      <span>Share this code with your rider when the parcel arrives.</span>
                    </div>
                  )}

                  {['Pending', 'Assigned', 'Accepted'].includes(o.status) && (
                    <button className="button-secondary" onClick={() => cancel(o)}>
                      Cancel delivery
                    </button>
                  )}
                </OrderCard>
              ))}
            </>
          )}
        </>
      )}
    </DashboardShell>
  );
}

const bookingSteps = [
  {
    title: 'Pickup details',
    fields: [
      ['senderName', 'Sender name'],
      ['senderPhone', 'Sender phone', 'tel'],
      ['pickupArea', 'Pickup area', 'area'],
      [
        'pickupAddress',
        'Complete pickup address',
        'text',
        'e.g. House 12, Kumaripati Road, near the bridge',
      ],
    ],
  },
  {
    title: 'Recipient details',
    fields: [
      ['receiverName', 'Recipient name'],
      ['receiverPhone', 'Recipient phone', 'tel'],
      ['dropArea', 'Delivery area', 'area'],
      [
        'dropAddress',
        'Complete delivery address',
        'text',
        'e.g. Shop 4, New Road, opposite the cinema hall',
      ],
    ],
  },
  {
    title: 'Parcel details',
    fields: [
      ['parcelType', 'Parcel type', ['Document', 'Box', 'Food', 'Other']],
      ['weight', 'Weight (kg)', 'number'],
      ['description', 'Description', 'text'],
    ],
  },
];

function BookingWizard({ areas, onBooked }) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState({});
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fieldValue = (name, fallback = '') => draft[name] ?? fallback;

  const saveStep = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const nextDraft = { ...draft, ...values };
    nextDraft.pickupAddress = (nextDraft.pickupAddress ?? '').trim();
    nextDraft.dropAddress = (nextDraft.dropAddress ?? '').trim();
    setDraft(nextDraft);
    setError('');
    setSuccess('');

    if (step === 0 && !nextDraft.pickupAddress) {
      setError('Enter a complete pickup address.');
      return;
    }

    if (step === 1 && !nextDraft.dropAddress) {
      setError('Enter a complete delivery address.');
      return;
    }

    if (step < bookingSteps.length - 1) {
      setStep(step + 1);
      return;
    }

    setBusy(true);
    try {
      const { data } = await api.post('/quote', nextDraft);
      setQuote(data);
      setStep(bookingSteps.length);
    } catch (e) {
      setError(e.response?.data?.message ?? 'Could not calculate the delivery quote. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const book = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/orders', draft);
      setDraft({});
      setQuote(null);
      setStep(0);
      setSuccess('Delivery booked. You can follow its progress below.');
      await onBooked();
    } catch (e) {
      setError(e.response?.data?.message ?? 'Could not book this delivery. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const current = bookingSteps[step];

  return (
    <section className="booking-card" id="new-delivery" aria-labelledby="booking-title">
      <div className="booking-card-heading">
        <div>
          <h3 id="booking-title">New delivery</h3>
          <p>It only takes a minute to arrange a pickup.</p>
        </div>
        <span className="step-count">
          STEP {Math.min(step + 1, bookingSteps.length + 1)} OF {bookingSteps.length + 1}
        </span>
      </div>

      <ol className="wizard-progress" aria-label="Booking progress">
        {['Pickup', 'Recipient', 'Parcel', 'Review'].map((label, index) => (
          <li
            key={label}
            className={index <= step ? 'complete' : ''}
            aria-current={index === step ? 'step' : undefined}
          >
            <span>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {current ? (
        <form className="booking-form" onSubmit={saveStep}>
          <h4>{current.title}</h4>
          <div className="form-grid">
            {current.fields.map(([name, label, type = 'text', placeholder]) => (
              <label key={name}>
                {label}
                {type === 'area' ? (
                  <select
                    name={name}
                    value={fieldValue(name, areas[0] ?? '')}
                    onChange={e => setDraft({ ...draft, [name]: e.target.value })}
                    required
                    disabled={!areas.length}
                  >
                    {areas.map(area => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                ) : Array.isArray(type) ? (
                  <select
                    name={name}
                    value={fieldValue(name, type[0])}
                    onChange={e => setDraft({ ...draft, [name]: e.target.value })}
                    required
                  >
                    {type.map(option => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : name === 'description' ? (
                  <textarea
                    name={name}
                    value={fieldValue(name)}
                    onChange={e => setDraft({ ...draft, [name]: e.target.value })}
                    maxLength="500"
                    rows="3"
                    placeholder="Optional parcel notes"
                  />
                ) : (
                  <input
                    name={name}
                    type={type}
                    value={fieldValue(name)}
                    onChange={e => setDraft({ ...draft, [name]: e.target.value })}
                    required
                    pattern={name.toLowerCase().includes('phone') ? '9[0-9]{9}' : undefined}
                    title={
                      name.toLowerCase().includes('phone')
                        ? 'Enter a 10-digit Nepal mobile number'
                        : undefined
                    }
                    min={name === 'weight' ? '0.1' : undefined}
                    max={name === 'weight' ? '20' : undefined}
                    step={name === 'weight' ? '0.1' : undefined}
                    placeholder={
                      placeholder ??
                      (name.toLowerCase().includes('phone') ? 'e.g. 9800000000' : undefined)
                    }
                  />
                )}
              </label>
            ))}
          </div>
          {step === 0 && draft.pickupArea && (
            <LocationPickerMap
              label="Pickup"
              area={draft.pickupArea}
              coordinates={draft.pickupCoordinates}
              onSelect={coordinates =>
                setDraft(previous => ({ ...previous, pickupCoordinates: coordinates }))
              }
            />
          )}
          {step === 1 && draft.dropArea && (
            <LocationPickerMap
              label="Drop-off"
              area={draft.dropArea}
              coordinates={draft.dropoffCoordinates}
              onSelect={coordinates =>
                setDraft(previous => ({ ...previous, dropoffCoordinates: coordinates }))
              }
            />
          )}
          <div className="wizard-actions">
            {step > 0 && (
              <button type="button" className="button-secondary" onClick={() => setStep(step - 1)}>
                Back
              </button>
            )}
            <button
              type="submit"
              disabled={
                busy || (current.fields.some(([name, , type]) => type === 'area') && !areas.length)
              }
            >
              {busy
                ? 'Calculating…'
                : step === bookingSteps.length - 1
                  ? 'Review delivery'
                  : 'Continue'}
            </button>
          </div>
        </form>
      ) : (
        <div className="quote-review">
          <h4>Review your delivery</h4>
          <div className="review-route">
            <div className="location-block location-pickup">
              <span className="detail-label">PICKUP LOCATION</span>
              <strong>{draft.pickupArea}</strong>
              <span className="location-address">{draft.pickupAddress}</span>
            </div>
            <span className="route-arrow" aria-hidden="true">
              →
            </span>
            <div className="location-block location-dropoff">
              <span className="detail-label">DELIVERY LOCATION</span>
              <strong>{draft.dropArea}</strong>
              <span className="location-address">{draft.dropAddress}</span>
            </div>
          </div>
          <div className="quote-total">
            <span>Estimated fare</span>
            <strong>Rs {quote?.fare}</strong>
          </div>
          <p className="quote-note">
            {quote?.distance} km · {draft.parcelType} · {draft.weight} kg · Cash on delivery
          </p>
          <div className="booking-review-details">
            <p>
              <strong>Sender:</strong> {draft.senderName} · {draft.senderPhone}
            </p>
            <p>
              <strong>Recipient:</strong> {draft.receiverName} · {draft.receiverPhone}
            </p>
            <p>
              <strong>Parcel notes:</strong> {draft.description || 'None'}
            </p>
          </div>
          <div className="review-edit-actions">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setStep(0);
                setError('');
              }}
            >
              Edit pickup
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setStep(1);
                setError('');
              }}
            >
              Edit recipient
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setStep(bookingSteps.length - 1);
                setError('');
              }}
            >
              Edit parcel
            </button>
          </div>
          <div className="wizard-actions">
            <button type="button" onClick={book} disabled={busy}>
              {busy ? 'Booking…' : 'Confirm booking'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="form-message error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="form-message success" role="status">
          {success}
        </p>
      )}
    </section>
  );
}

// ==========================================
// RIDER DASHBOARD
// ==========================================

export function Rider({ onLogout }) {
  const [data, load] = useData('/rider');
  const areas = useAreas();
  const activeOrderIds = (data?.orders ?? [])
    .filter(order => ['Assigned', 'Accepted', 'Picked Up', 'In Transit'].includes(order.status))
    .map(order => order._id);
  const activeOrderKey = activeOrderIds.join(',');
  const [trackingState, setTrackingState] = useState('');
  const [currentGps, setCurrentGps] = useState(null);

  useEffect(() => {
    if (data?.profile?.status !== 'active') return undefined;
    const token = localStorage.getItem('token');
    const socket = token && activeOrderIds.length ? io({ auth: { token } }) : null;
    socket?.on('connect', () => setTrackingState('Connected; waiting for GPS permission.'));
    socket?.on('connect_error', () => setTrackingState('Live tracking connection unavailable.'));

    if (!navigator.geolocation) {
      setCurrentGps(null);
      setTrackingState('This browser does not provide GPS location.');
      return () => socket?.disconnect();
    }
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const location = { lat: coords.latitude, lng: coords.longitude };
        setCurrentGps([location.lat, location.lng]);
        socket?.emit('rider:location', location);
        if (socket) setTrackingState('Sharing live location for active deliveries.');
      },
      () => {
        setCurrentGps(null);
        setTrackingState('Location permission is unavailable; area centers are approximate.');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
      socket?.disconnect();
    };
  }, [data?.profile?.status, activeOrderKey]);

  // Show Loading Message
  if (!data) {
    return (
      <DashboardShell title="Rider" items={riderMenu} onLogout={onLogout} profilePath="/rider/profile">
        <p>Loading rider dashboard…</p>
      </DashboardShell>
    );
  }

  const { profile, orders, optimizedRoute } = data;

  // Check Rider Application Status
  if (profile.status !== 'active') {
    return (
      <DashboardShell title="Rider" items={pendingRiderMenu} onLogout={onLogout}>
        <section id="rider-application" className="dashboard-section">
          <p className="eyebrow">RIDER APPLICATION</p>
          <h2>Your application is {profile.status}</h2>
        </section>
      </DashboardShell>
    );
  }

  // Update Rider Availability or Area
  const update = body =>
    run(async () => {
      await api.patch('/rider', body);
      await load();
    });

  // Perform Rider Order Actions
  const act = (id, action, body) =>
    run(async () => {
      await api.post(`/rider/orders/${id}/${action}`, body);

      await load();
    });

  // Reusable Action Button
  const button = (o, action, label, body) => (
    <button onClick={() => act(o._id, action, body)}>{label}</button>
  );

  return (
    <DashboardShell title="Rider" items={riderMenu} onLogout={onLogout} profilePath="/rider/profile">
      {page => (
        <>
          {page === 'rider-availability' && (
            <section id="rider-availability" className="dashboard-section">
              <p className="eyebrow">RIDER STATUS</p>
              <h2>{profile.available ? 'You are available' : 'You are unavailable'}</h2>
              <p className="availability-summary">
                {activeOrderIds.length} active assignment{activeOrderIds.length === 1 ? '' : 's'} ·{' '}
                {profile.area || 'No service area selected'}
              </p>

              <button
                onClick={() =>
                  update({
                    available: !profile.available,
                  })
                }
              >
                {profile.available ? 'Go unavailable' : 'Go available'}
              </button>

              <label className="rider-area-select">
                Current area
                <select
                  value={profile.area}
                  onChange={e =>
                    update({
                      area: e.target.value,
                    })
                  }
                >
                  {areas.map(a => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
            </section>
          )}

          {page === 'rider-route' && (
            <section id="rider-route" className="dashboard-section">
              {!orders.some(o =>
                ['Assigned', 'Accepted', 'Picked Up', 'In Transit'].includes(o.status),
              ) && <RiderAreaMap area={profile.area} />}

              {trackingState && (
                <p className="map-note" role="status">
                  {trackingState}
                </p>
              )}

              {optimizedRoute?.stops?.length > 0 ? (
                <>
                  <p className="route-distance">
                    {optimizedRoute.distance} km planned across {optimizedRoute.stops.length} stops.
                    Travel time is not estimated because the area graph has no reliable speed data.
                  </p>
                  <OptimizedRouteMap
                    stops={optimizedRoute.stops}
                    orders={orders}
                    currentPosition={currentGps}
                  />
                  <ol className="route-stop-list">
                    {optimizedRoute.stops.map((stop, index) => {
                      const order = orders.find(item => item._id === stop.orderId);
                      return (
                        <li key={`${stop.orderId}-${stop.type}`}>
                          <span>Stop {index + 1}</span>
                          <strong>{stop.type}</strong>
                          <span>
                            {order?.receiverName ?? 'Delivery'} · {stop.area}
                          </span>
                          {(stop.type === 'pickup'
                            ? order?.pickupAddress
                            : order?.dropAddress
                          )?.trim() && (
                            <span className="route-stop-address">
                              {stop.type === 'pickup' ? order.pickupAddress : order.dropAddress}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </>
              ) : (
                <div className="empty-state">
                  <h2>No route stops yet</h2>
                  <p>Your route plan will appear here when you have active assignments.</p>
                </div>
              )}
            </section>
          )}

          {page === 'rider-assignments' && (
            <section id="rider-assignments">
              <h2>Assignments and history</h2>
              {!orders.length && <p>No assignments yet. Stay available to receive one.</p>}

              {orders.map(o => (
                <OrderCard key={o._id} o={o}>
                  {o.status !== 'Delivered' && <DeliveryMap order={o} riderArea={profile.area} />}

                  {/* Accept or Reject Assignment */}
                  {o.status === 'Assigned' && (
                    <>
                      {button(o, 'accept', 'Accept')}
                      {button(o, 'reject', 'Reject')}
                    </>
                  )}

                  {/* Mark Parcel as Picked Up */}
                  {o.status === 'Accepted' && button(o, 'pickup', 'Mark picked up')}

                  {/* Start Delivery Transit */}
                  {o.status === 'Picked Up' && button(o, 'transit', 'Start transit')}

                  {/* Confirm Delivery Using Customer OTP */}
                  {o.status === 'In Transit' && (
                    <Form
                      fields={[['otp', 'Customer OTP']]}
                      button="Confirm delivery"

                      onSubmit={async d => {
                        await api.post(`/rider/orders/${o._id}/deliver`, d);

                        await load();
                      }}
                    />
                  )}

                  {o.status === 'Delivered' &&
                    o.paymentMethod === 'COD' &&
                    ['Pending', 'Failed'].includes(o.paymentStatus) && (
                      <div className="collection-actions">
                        <p>Cash due: Rs {o.totalAmount ?? o.fare}</p>
                        {button(o, 'collect', 'Mark cash received', {
                          paymentStatus: 'Paid',
                          amount: o.totalAmount ?? o.fare,
                        })}
                        {button(o, 'collect', 'Mark not collected', { paymentStatus: 'Failed' })}
                      </div>
                    )}
                </OrderCard>
              ))}
            </section>
          )}
        </>
      )}
    </DashboardShell>
  );
}

// ==========================================
// PROFILE PAGES
// ==========================================

function ProfilePageShell({ title, description, children }) {
  return (
    <section className="profile-page">
      <div className="page-intro">
        <p className="eyebrow">ACCOUNT</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {children}
    </section>
  );
}

export function CustomerProfile({ onLogout, onPictureChange }) {
  const [profile, load, loadError] = useData('/customer/profile');

  const syncProfile = updatedUser => {
    const sessionUser = { ...JSON.parse(localStorage.getItem('user') || '{}'), ...profile, ...updatedUser };
    localStorage.setItem('user', JSON.stringify(sessionUser));
    onPictureChange?.(sessionUser);
  };

  return (
    <DashboardShell
      title="Customer"
      items={customerMenu}
      onLogout={onLogout}
      profilePath="/customer/profile"
    >
      <ProfilePageShell
        title="Customer profile"
        description="View your account details and update your name or profile photo."
      >
        {loadError && <p className="form-message error" role="alert">{loadError}</p>}
        {!profile && !loadError && <p role="status">Loading profile…</p>}
        {profile && <ProfileEditor
          user={profile}
          editableName
          singleEditPhoto
          onPictureChange={syncProfile}
          onSaveProfile={async updates => {
            const { data } = await api.patch('/customer/profile', updates);
            await load();
            return data;
          }}
          fields={[
            ['Full name', profile.name],
            ['Email', profile.email],
            ['Phone number', profile.phone],
          ]}
        />}
      </ProfilePageShell>
    </DashboardShell>
  );
}

export function RiderProfile({ onLogout, onPictureChange }) {
  const [data, load, loadError] = useData('/rider');
  const areas = useAreas();
  const profile = data?.profile ?? {};

  return (
    <DashboardShell
      title="Rider"
      items={riderMenu}
      onLogout={onLogout}
      profilePath="/rider/profile"
    >
      <ProfilePageShell
        title="Rider profile"
        description="View your rider details and edit your profile photo or work settings."
      >
        {loadError && (
          <p className="form-message error" role="alert">
            {loadError}
          </p>
        )}
        <ProfileEditor
          user={profile}
          onPictureChange={updatedUser => {
            onPictureChange?.(updatedUser);
            load();
          }}
          onSaveSettings={async settings => {
            await api.patch('/rider', settings);
            await load();
          }}
          settings={{ available: profile.available, area: profile.area }}
          areas={areas}
          fields={[
            ['Full name', profile.name],
            ['Email', profile.email],
            ['Phone number', profile.phone],
            ['Address', '', 'No address is stored on your account'],
            ['Vehicle type', profile.vehicle],
            ['Vehicle number', '', 'No vehicle number is stored on your account'],
            ['License information', profile.license, profile.license ? 'Submitted during rider application; read-only' : undefined],
            ['Availability', profile.available ? 'Available' : 'Unavailable'],
            ['Service area', profile.area],
          ]}
        />
      </ProfilePageShell>
    </DashboardShell>
  );
}

// ==========================================
// ADMIN DASHBOARD
// ==========================================

export function Admin({ onLogout }) {
  const [sort, setSort] = useState('date');
  const [orderStatus, setOrderStatus] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [peopleRole, setPeopleRole] = useState('all');
  const [peopleSearch, setPeopleSearch] = useState('');
  const [assignmentReport, setAssignmentReport] = useState(null);

  const [data, load, loadError] = useData(`/admin?sort=${sort}`);

  // Show Loading Message
  if (!data) {
    return (
      <DashboardShell title="Admin" items={adminMenu} onLogout={onLogout}>
        {loadError ? (
          <section className="empty-state" role="alert">
            <h2>Admin dashboard unavailable</h2>
            <p>{loadError}</p>
            <button onClick={load}>Retry</button>
          </section>
        ) : (
          <p>Loading admin dashboard…</p>
        )}
      </DashboardShell>
    );
  }

  const users = Array.isArray(data.users) ? data.users : [];
  const orders = Array.isArray(data.orders) ? data.orders : [];
  const revenue = Number(data.revenue ?? 0);
  const paymentSummary = data.paymentSummary ?? {
    cashCollected: 0,
    cashOutstanding: 0,
    byRider: [],
  };
  const analytics = data.analytics ?? {
    statusCounts: {},
    ordersByPickupArea: [],
    availableRiders: 0,
  };

  // Calculate dashboard statistics from the records returned by the API.
  const riders = users.filter(u => u.role === 'rider');
  const customers = users.filter(u => u.role === 'customer');
  const delivered = orders.filter(o => o.status === 'Delivered').length;
  const cancelled = orders.filter(o => o.status === 'Cancelled').length;
  const open = orders.length - delivered - cancelled;
  const visiblePeople = users.filter(user => {
    const matchesRole = peopleRole === 'all' || user.role === peopleRole;
    const query = peopleSearch.trim().toLowerCase();
    return (
      matchesRole &&
      (!query ||
        [user.name, user.email, user.phone, user.role, user.status].some(value =>
          String(value ?? '')
            .toLowerCase()
            .includes(query),
        ))
    );
  });
  const visibleOrders = orders.filter(order => {
    const matchesStatus = orderStatus === 'all' || order.status === orderStatus;
    const query = orderSearch.trim().toLowerCase();
    return (
      matchesStatus &&
      (!query ||
        [
          order._id,
          order.customer?.name,
          order.rider?.name,
          order.senderName,
          order.receiverName,
          order.pickupArea,
          order.dropArea,
        ].some(value =>
          String(value ?? '')
            .toLowerCase()
            .includes(query),
        ))
    );
  });

  // Update User or Rider Status
  const setStatus = (id, status) =>
    run(async () => {
      await api.patch(`/admin/users/${id}`, { status });

      await load();
    });

  // Assign Rider to an Order
  const assign = (id, riderId) =>
    run(async () => {
      await api.post(`/admin/orders/${id}/assign`, { riderId });

      await load();
    });

  const assignBatch = () =>
    run(async () => {
      const response = await api.post('/admin/orders/assign-batch', { limit: 30 });
      setAssignmentReport(response.data);
      await load();
    });

  const resetOtp = id =>
    run(async () => {
      await api.post(`/admin/orders/${id}/otp/reset`);
      await load();
    });

  const recordRemittance = id =>
    run(async () => {
      await api.post(`/admin/orders/${id}/remit`);
      await load();
    });

  return (
    <DashboardShell title="Admin" items={adminMenu} onLogout={onLogout}>
      {page => (
        <>
          {page === 'admin-overview' && (
            <section className="admin-page">
              <div className="page-intro">
                <p className="eyebrow">ADMINISTRATION</p>
                <h2>Operations overview</h2>
                <p>Current service activity from SwiftDrop records.</p>
              </div>
              <div className="stats-grid">
                <article className="stat-card">
                  <span>Customers</span>
                  <strong>{customers.length}</strong>
                </article>
                <article className="stat-card">
                  <span>Riders</span>
                  <strong>{riders.length}</strong>
                  <small>{analytics.availableRiders} available</small>
                </article>
                <article className="stat-card">
                  <span>Open deliveries</span>
                  <strong>{open}</strong>
                  <small>{analytics.activeDeliveries ?? 0} assigned or in progress</small>
                </article>
                <article className="stat-card">
                  <span>Paid revenue</span>
                  <strong>Rs {revenue.toLocaleString()}</strong>
                  <small>Delivered and paid orders</small>
                </article>
              </div>
              <section className="collection-summary">
                <h3>Cash collection</h3>
                <p>
                  Collected by riders: Rs {paymentSummary.cashCollected}. Still outstanding: Rs{' '}
                  {paymentSummary.cashOutstanding}.
                </p>
                {paymentSummary.byRider?.length > 0 && (
                  <ul>
                    {paymentSummary.byRider.map(r => (
                      <li key={r.riderId}>
                        {r.riderName}: Rs {r.outstanding} outstanding
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <div className="admin-status-summary">
                <h3>Order status</h3>
                {Object.entries(analytics.statusCounts ?? {}).map(([status, count]) => (
                  <span key={status} className="count-pill">
                    {status}: {count}
                  </span>
                ))}
              </div>
            </section>
          )}

          {page === 'admin-people' && (
            <section className="admin-page">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">ACCOUNT MANAGEMENT</p>
                  <h2>People</h2>
                </div>
                <span className="count-pill">{visiblePeople.length} shown</span>
              </div>
              <div className="admin-filters">
                <label>
                  Search people
                  <input
                    value={peopleSearch}
                    onChange={e => setPeopleSearch(e.target.value)}
                    placeholder="Name, email, phone"
                  />
                </label>
                <label>
                  Role
                  <select value={peopleRole} onChange={e => setPeopleRole(e.target.value)}>
                    <option value="all">All roles</option>
                    <option value="customer">Customers</option>
                    <option value="rider">Riders</option>
                    <option value="admin">Admins</option>
                  </select>
                </label>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th>Role / profile</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePeople.map(u => (
                      <tr key={u._id}>
                        <td>
                          <div className="people-identity">
                            <ProfileAvatar user={u} />
                            <span>
                              {u.name}
                              <br />
                              <small>
                                {u.email}
                                {u.phone ? ` · ${u.phone}` : ''}
                              </small>
                            </span>
                          </div>
                        </td>
                        <td>
                          {u.role}
                          {u.license && ` · ${u.vehicle}, ${u.license}`}
                          {u.area && (
                            <>
                              <br />
                              <small>{u.area}</small>
                            </>
                          )}
                        </td>
                        <td>
                          <span className={`status-badge status-${String(u.status).toLowerCase()}`}>
                            {u.status}
                          </span>
                        </td>
                        <td className="admin-actions">
                          {u.status !== 'active' && (
                            <button onClick={() => setStatus(u._id, 'active')}>
                              {u.status === 'suspended' ? 'Reactivate' : 'Approve'}
                            </button>
                          )}
                          {u.status === 'pending' && (
                            <button
                              className="button-secondary"
                              onClick={() => setStatus(u._id, 'rejected')}
                            >
                              Reject
                            </button>
                          )}
                          {u.status === 'active' && u.role !== 'admin' && (
                            <button
                              className="button-secondary"
                              onClick={() => setStatus(u._id, 'suspended')}
                            >
                              Suspend
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {visiblePeople.length === 0 && (
                  <p className="empty-state">No people match these filters.</p>
                )}
              </div>
            </section>
          )}

          {page === 'admin-orders' && (
            <section className="admin-page">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">FULFILMENT</p>
                  <h2>Orders</h2>
                </div>
                <span className="count-pill">{visibleOrders.length} shown</span>
              </div>
              <button className="button-secondary" onClick={assignBatch}>
                Assign pending orders in batch
              </button>
              {assignmentReport?.comparison && (
                <p className="payment-line" role="status">
                  Batch assigned {assignmentReport.assigned} orders. Matching cost: Hungarian score{' '}
                  {assignmentReport.comparison.hungarianCost}; greedy baseline{' '}
                  {assignmentReport.comparison.greedyCost} across{' '}
                  {assignmentReport.comparison.datasetOrders} orders.
                </p>
              )}
              <div className="admin-filters">
                <label>
                  Search orders
                  <input
                    value={orderSearch}
                    onChange={e => setOrderSearch(e.target.value)}
                    placeholder="Order, customer, rider, area"
                  />
                </label>
                <label>
                  Status
                  <select value={orderStatus} onChange={e => setOrderStatus(e.target.value)}>
                    <option value="all">All statuses</option>
                    {[
                      'Pending',
                      'Assigned',
                      'Accepted',
                      'Picked Up',
                      'In Transit',
                      'Delivered',
                      'Cancelled',
                    ].map(status => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Sort by
                  <select value={sort} onChange={e => setSort(e.target.value)}>
                    <option value="date">Newest</option>
                    <option value="distance">Distance</option>
                    <option value="fare">Fare</option>
                  </select>
                </label>
              </div>
              {visibleOrders.map(o => (
                <OrderCard key={o._id} o={o}>
                  <p>
                    Customer: {o.customer?.name ?? o.senderName}. Rider:{' '}
                    {o.rider?.name ?? 'Unassigned'}.
                  </p>
                  {o.paymentMethod && (
                    <p className="payment-line">
                      {o.paymentMethod} · {o.paymentStatus} · collected Rs {o.amountCollected ?? 0}{' '}
                      · remitted Rs {o.amountRemitted ?? 0}
                    </p>
                  )}
                  {o.otpLockedUntil && (
                    <button className="button-secondary" onClick={() => resetOtp(o._id)}>
                      Reset OTP lock
                    </button>
                  )}
                  {o.paymentStatus === 'Paid' &&
                    Number(o.amountCollected ?? 0) > Number(o.amountRemitted ?? 0) && (
                      <button className="button-secondary" onClick={() => recordRemittance(o._id)}>
                        Record cash remittance
                      </button>
                    )}
                  {['Pending', 'Assigned'].includes(o.status) && (
                    <div className="admin-actions">
                      <button onClick={() => assign(o._id)}>Auto-assign</button>
                      <select
                        value=""
                        aria-label={`Assign rider for order ${String(o._id).slice(-7)}`}
                        onChange={e => assign(o._id, e.target.value)}
                      >
                        <option value="" disabled>
                          Assign manually
                        </option>
                        {riders
                          .filter(r => r.available && r.status === 'active')
                          .map(r => (
                            <option key={r._id} value={r._id}>
                              {r.name} ({r.area})
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </OrderCard>
              ))}
              {visibleOrders.length === 0 && (
                <p className="empty-state">No orders match these filters.</p>
              )}
            </section>
          )}

          {page === 'admin-tracking' && <AdminTracking />}
          {page === 'admin-reports' && (
            <AdminReports
              analytics={analytics}
              delivered={delivered}
              cancelled={cancelled}
              revenue={revenue}
              paymentSummary={paymentSummary}
            />
          )}
        </>
      )}
    </DashboardShell>
  );
}

function AdminTracking() {
  const [data, , error] = useData('/admin/tracking');
  const [locations, setLocations] = useState({});
  const orders = data?.orders ?? [];
  const orderKey = orders.map(order => order._id).join(',');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || !orders.length) return undefined;
    const socket = io({ auth: { token } });
    socket.on('connect', () =>
      orders.forEach(order => socket.emit('order:watch', String(order._id))),
    );
    socket.on('delivery:location', update => {
      if (!update?.orderId || !Number.isFinite(update.lat) || !Number.isFinite(update.lng)) return;
      setLocations(previous => ({ ...previous, [String(update.orderId)]: update }));
    });
    return () => socket.disconnect();
  }, [orderKey]);

  if (!data && !error) return <p>Loading live tracking…</p>;
  return (
    <section className="admin-page">
      <div className="section-heading">
        <div>
          <p className="eyebrow">ACTIVE DELIVERIES</p>
          <h2>Live tracking</h2>
        </div>
        <span className="count-pill">{orders.length} active</span>
      </div>
      {error && (
        <p className="form-message error" role="alert">
          {error}
        </p>
      )}
      {!orders.length ? (
        <div className="empty-state">
          <h3>No active deliveries</h3>
          <p>Assigned and in-progress orders will appear here.</p>
        </div>
      ) : (
        <>
          <AdminLiveMap orders={orders} locations={locations} />
          <div className="tracking-rider-grid">
            {(data.riders ?? []).map(rider => (
              <article className="tracking-rider-card" key={rider.id}>
                <ProfileAvatar user={rider} />
                <span className={`status-badge status-${rider.availability}`}>
                  {rider.availability}
                </span>
                <strong>{rider.name}</strong>
                <span>
                  {rider.area || 'Area not set'} · {rider.vehicle || 'Vehicle not listed'}
                </span>
                <small>
                  {rider.activeAssignments} active assignment
                  {rider.activeAssignments === 1 ? '' : 's'}
                  {rider.phone ? ` · ${rider.phone}` : ''}
                </small>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ReportBars({ title, items, labelKey }) {
  const list = items ?? [];
  const maximum = Math.max(1, ...list.map(item => Number(item.count ?? 0)));
  return (
    <section className="report-panel">
      <h3>{title}</h3>
      {list.length ? (
        <div className="report-bars">
          {list.map(item => (
            <div className="report-bar-row" key={item[labelKey]}>
              <span>{item[labelKey]}</span>
              <div className="report-bar-track">
                <i style={{ width: `${(Number(item.count ?? 0) / maximum) * 100}%` }} />
              </div>
              <strong>{item.count ?? 0}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p>No recorded orders for this period.</p>
      )}
    </section>
  );
}

function AdminReports({ analytics, delivered, cancelled, revenue, paymentSummary }) {
  const performance = analytics.riderPerformance ?? [];
  return (
    <section className="admin-page">
      <div className="page-intro">
        <p className="eyebrow">OPERATIONS DATA</p>
        <h2>Reports</h2>
        <p>Counts and totals are calculated from saved deliveries and payments.</p>
      </div>
      <div className="stats-grid">
        <article className="stat-card">
          <span>Delivered</span>
          <strong>{delivered}</strong>
        </article>
        <article className="stat-card">
          <span>Cancelled</span>
          <strong>{cancelled}</strong>
        </article>
        <article className="stat-card">
          <span>Paid revenue</span>
          <strong>Rs {revenue.toLocaleString()}</strong>
        </article>
        <article className="stat-card">
          <span>Cash outstanding</span>
          <strong>Rs {Number(paymentSummary.cashOutstanding ?? 0).toLocaleString()}</strong>
        </article>
      </div>
      <div className="reports-grid">
        <ReportBars title="Orders · last 7 days" items={analytics.ordersPerDay} labelKey="date" />
        <ReportBars
          title="Orders · last 12 months"
          items={analytics.ordersPerMonth}
          labelKey="month"
        />
        <ReportBars title="Pickup areas" items={analytics.ordersByPickupArea} labelKey="area" />
      </div>
      <section className="report-panel">
        <h3>Rider performance</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Rider</th>
                <th>Status</th>
                <th>Assigned</th>
                <th>Delivered</th>
                <th>Active</th>
                <th>Paid revenue</th>
              </tr>
            </thead>
            <tbody>
              {performance.map(rider => (
                <tr key={rider.riderId}>
                  <td>{rider.name}</td>
                  <td>{rider.status}</td>
                  <td>{rider.assigned}</td>
                  <td>{rider.delivered}</td>
                  <td>{rider.active}</td>
                  <td>Rs {Number(rider.paidRevenue ?? 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {performance.length === 0 && <p>No rider delivery records yet.</p>}
        </div>
      </section>
    </section>
  );
}
