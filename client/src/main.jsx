// ==========================================
// IMPORTS
// ==========================================

import { Component, useState } from 'react';

import { createRoot } from 'react-dom/client';

import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  Navigate,
  useNavigate,
  useLocation,
} from 'react-router-dom';

import { api, useAreas, Form, ProfileAvatar } from './common.jsx';

import {
  Customer,
  Rider,
  Admin,
  CustomerProfile,
  RiderProfile,
} from './dashboards.jsx';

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
  const location = useLocation();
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
            <Link
              className="profile-nav-item"
              to={user.role === 'customer' ? '/customer/profile' : `/${user.role}`}
            >
              <ProfileAvatar user={user} />
              <span className="user-greeting">Hi, {user.name}</span>
            </Link>
          ) : (
            <>
              <Link className="nav-link" to="/login">
                Log in
              </Link>

              <Link className="nav-signup" to="/register">
                Sign up
              </Link>

              {location.pathname !== '/apply' && (
                <Link className="nav-apply" to="/apply">
                  Become a Rider
                </Link>
              )}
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

          <Route path="/customer" element={guard('customer', <Customer onLogout={logout} />)} />
          <Route
            path="/customer/profile"
            element={
              guard(
                'customer',
                <CustomerProfile onLogout={logout} onPictureChange={setUser} />,
              )
            }
          />

          {/* ================================= */}
          {/* RIDER DASHBOARD */}
          {/* ================================= */}

          <Route path="/rider" element={guard('rider', <Rider onLogout={logout} />)} />
          <Route
            path="/rider/profile"
            element={
              guard('rider', <RiderProfile onLogout={logout} onPictureChange={setUser} />)
            }
          />

          {/* ================================= */}
          {/* ADMIN DASHBOARD */}
          {/* ================================= */}

          <Route path="/admin" element={guard('admin', <Admin onLogout={logout} />)} />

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
      <section className="landing-layout landing-hero" aria-labelledby="landing-title">
        <div className="landing-copy">
          <p className="landing-kicker">LOCAL PARCEL DELIVERY · KATHMANDU</p>
          <h1 id="landing-title" className="landing-title">
            Send parcels with ease.
          </h1>
          <p className="landing-description">
            SwiftDrop helps you book a local parcel pickup and follow its delivery.
          </p>

          <div className="landing-actions">
            <Link className="landing-primary" to="/register">
              Send a parcel
            </Link>
            <Link className="landing-secondary" to="/login">
              Log in
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-section" aria-labelledby="how-it-works-title">
        <div className="landing-section-heading">
          <p className="eyebrow">HOW IT WORKS</p>
          <h2 id="how-it-works-title">Three simple steps</h2>
        </div>
        <ol className="landing-steps">
          <li className="landing-step">
            <span className="landing-step-number">1</span>
            <h3>Book your parcel</h3>
          </li>
          <li className="landing-step">
            <span className="landing-step-number">2</span>
            <h3>Confirm your delivery</h3>
          </li>
          <li className="landing-step">
            <span className="landing-step-number">3</span>
            <h3>Track your parcel</h3>
          </li>
        </ol>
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
