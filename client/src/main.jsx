// ==========================================
// IMPORTS
// ==========================================

import { Component, useState } from 'react';

import { createRoot } from 'react-dom/client';

import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';

import { api, useAreas, Form, ProfileAvatar } from './common.jsx';

import { Customer, Rider, Admin } from './dashboards.jsx';

import './styles.css';

// ==========================================
// COMMON AUTHENTICATION FORM FIELDS
// ==========================================

const base = [
  ['name', 'Full name'],
  ['email', 'Email', 'email'],
  ['phone', 'Phone (10 digits)', 'tel'],
  ['password', 'Password (8+ characters)', 'password'],
];

// ==========================================
// MAIN APP COMPONENT
// ==========================================

function App() {
  // User Authentication State
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));

  const go = useNavigate();
  const areas = useAreas();

  // ========================================
  // LOGOUT FUNCTION
  // ========================================

  const logout = () => {
    localStorage.clear();

    setUser(null);

    go('/login');
  };

  // ========================================
  // LOGIN FUNCTION
  // ========================================

  const login = async d => {
    const { data } = await api.post('/login', d);

    // Save Authentication Details
    localStorage.setItem('token', data.token);

    localStorage.setItem('user', JSON.stringify(data.user));

    setUser(data.user);

    // Redirect According to User Role
    go(`/${data.user.role}`);
  };

  // ========================================
  // SIGNUP AND RIDER APPLICATION FUNCTION
  // ========================================

  const signup = url => async d => {
    await api.post(url, d);

    alert(
      url === '/apply'
        ? 'Application sent. Log in to check its status.'
        : 'Account created. Log in.',
    );

    go('/login');
  };

  const changeProfilePicture = async event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('Choose an image smaller than 5 MB.');
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const profilePicture = canvas.toDataURL('image/webp', 0.82);
      if (profilePicture.length > 100_000) throw new Error('Image could not be compressed enough.');
      const { data: updatedUser } = await api.patch('/profile', { profilePicture });
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
    } catch (error) {
      alert(error.response?.data?.message ?? error.message ?? 'Could not update your picture.');
    }
  };

  // ========================================
  // REUSABLE PAGE COMPONENT
  // ========================================

  const page = (title, description, form, footer, className = '') => (
    <section className={`form-page page-transition ${className}`}>
      <div className="form-page-copy">
        <p className="eyebrow">SWIFTDROP · KATHMANDU</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="form-page-card">
        {form}
        {footer}
      </div>
    </section>
  );

  // ========================================
  // ROLE-BASED ROUTE PROTECTION
  // ========================================

  const guard = (role, el) => {
    return user?.role === role ? el : <Navigate to="/" />;
  };

  // ========================================
  // APP LAYOUT AND NAVIGATION
  // ========================================

  return (
    <>
      {/* Header */}
      <header>
        <Link to="/" className="brand" aria-label="SwiftDrop home">
          <span>SwiftDrop</span>
        </Link>

        <nav>
          {user ? (
            <>
              <div className="profile-nav-item">
                <label className="profile-picture-control">
                  <ProfileAvatar user={user} />
                  <span>Change photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Upload profile picture"
                    onChange={changeProfilePicture}
                  />
                </label>
                <span className="user-greeting">Hi, {user.name}</span>
              </div>

              <button className="nav-logout" onClick={logout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link className="nav-link" to="/login">
                Log in
              </Link>

              <Link className="nav-signup" to="/register">
                Sign up
              </Link>

              <Link className="nav-apply" to="/apply">
                Become a rider
              </Link>
            </>
          )}
        </nav>
      </header>

      {/* Main Content */}
      <main>
        <Routes>
          {/* ================================= */}
          {/* LOGIN PAGE */}
          {/* ================================= */}

          <Route path="/" element={user ? <Navigate to={`/${user.role}`} /> : <Landing />} />

          <Route
            path="/login"
            element={
              user ? (
                <Navigate to={`/${user.role}`} />
              ) : (
                page(
                  'Log in',
                  'Sign in to manage your deliveries and assignments.',
                  <Form
                    fields={base.filter(([name]) => ['email', 'password'].includes(name))}
                    button="Log in"
                    onSubmit={login}
                  />,
                  <p className="form-switch">
                    New customer? <Link to="/register">Create an account</Link>
                  </p>,
                )
              )
            }
          />

          {/* ================================= */}
          {/* CUSTOMER REGISTRATION PAGE */}
          {/* ================================= */}

          <Route
            path="/register"
            element={page(
              'Create your account',
              'Book and follow deliveries from one simple dashboard.',

              <Form fields={base} button="Sign up" onSubmit={signup('/register')} />,
              <p className="form-switch">
                Already have an account? <Link to="/login">Log in</Link>
              </p>,
              'signup-page',
            )}
          />

          {/* ================================= */}
          {/* RIDER APPLICATION PAGE */}
          {/* ================================= */}

          <Route
            path="/apply"
            element={page(
              'Ride with SwiftDrop',
              'Send your application to our team. You can log in to check its status after applying.',

              <Form
                fields={[
                  ...base,

                  ['area', 'Your area', areas],

                  ['vehicle', 'Vehicle', ['Motorbike', 'Scooter', 'Bicycle']],

                  ['license', 'License or ID number'],
                ]}
                button="Send application"
                onSubmit={signup('/apply')}
              />,
              <p className="form-switch">
                Already applied? <Link to="/login">Go to log in</Link>
              </p>,
            )}
          />

          {/* ================================= */}
          {/* CUSTOMER DASHBOARD */}
          {/* ================================= */}

          <Route path="/customer" element={guard('customer', <Customer />)} />

          {/* ================================= */}
          {/* RIDER DASHBOARD */}
          {/* ================================= */}

          <Route path="/rider" element={guard('rider', <Rider />)} />

          {/* ================================= */}
          {/* ADMIN DASHBOARD */}
          {/* ================================= */}

          <Route path="/admin" element={guard('admin', <Admin />)} />

          {/* ================================= */}
          {/* INVALID ROUTES */}
          {/* ================================= */}

          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="site-footer-brand">
            <Link to="/" className="footer-brand" aria-label="SwiftDrop home">
              <span className="footer-brand-mark" aria-hidden="true">
                S
              </span>
              <span>SwiftDrop</span>
            </Link>
            <p>Local parcel delivery, made simple.</p>
          </div>

          <nav className="site-footer-links" aria-label="Footer navigation">
            <Link to={user ? `/${user.role}` : '/login'}>Dashboard</Link>
            <Link to="/register">Book a delivery</Link>
            <Link to="/apply">Ride with us</Link>
          </nav>

          <p className="site-footer-copyright">
            © {new Date().getFullYear()} SwiftDrop · Kathmandu
          </p>
        </div>
      </footer>
    </>
  );
}

function Landing() {
  return (
    <div className="landing-page page-transition">
      <section className="landing-layout">
        <div className="landing-copy">
          <p className="landing-kicker">PARCEL DELIVERY · KATHMANDU</p>
          <h2>
            Send a parcel
            <br />
            across the city.
          </h2>
          <p className="landing-description">
            Book a pickup, review the estimated fare, and follow the delivery status from your
            account.
          </p>

          <div className="landing-actions">
            <Link className="landing-primary" to="/register">
              Create a customer account
            </Link>
            <Link className="landing-secondary" to="/apply">
              Apply to become a rider
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('SwiftDrop render failed:', error);
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="app-error" role="alert">
          <p className="eyebrow">SWIFTDROP</p>
          <h1>This page could not be displayed</h1>
          <p>
            Reload the app. If the problem continues, check that both the client and server are
            running.
          </p>
          <button onClick={() => window.location.reload()}>Reload page</button>
        </main>
      );
    }
    return this.props.children;
  }
}

// ==========================================
// RENDER REACT APPLICATION
// ==========================================

createRoot(document.getElementById('root')).render(
  <AppErrorBoundary>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </AppErrorBoundary>,
);
