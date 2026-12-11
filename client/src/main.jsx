
// ==========================================
// IMPORTS
// ==========================================

import { useState } from 'react';

import { createRoot } from 'react-dom/client';

import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  Navigate,
  useNavigate
} from 'react-router-dom';

import {
  api,
  useAreas,
  Form
} from './common.jsx';

import {
  Customer,
  Rider,
  Admin
} from './dashboards.jsx';

import './styles.css';


// ==========================================
// COMMON AUTHENTICATION FORM FIELDS
// ==========================================

const base = [
  ['name', 'Full name'],
  ['email', 'Email', 'email'],
  ['phone', 'Phone (10 digits)', 'tel'],
  ['password', 'Password (8+ characters)', 'password']
];


// ==========================================
// MAIN APP COMPONENT
// ==========================================

function App() {

  // User Authentication State
  const [user, setUser] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null')
  );

  const go = useNavigate();
  const areas = useAreas();


  // ========================================
  // LOGOUT FUNCTION
  // ========================================

  const logout = () => {
    localStorage.clear();

    setUser(null);

    go('/');
  };


  // ========================================
  // LOGIN FUNCTION
  // ========================================

  const login = async d => {

    const { data } = await api.post('/login', d);

    // Save Authentication Details
    localStorage.setItem('token', data.token);

    localStorage.setItem(
      'user',
      JSON.stringify(data.user)
    );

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
        : 'Account created. Log in.'
    );

    go('/');
  };


  // ========================================
  // REUSABLE PAGE COMPONENT
  // ========================================

  const page = (title, form) => (
    <>
      <h2>{title}</h2>
      {form}
    </>
  );


  // ========================================
  // ROLE-BASED ROUTE PROTECTION
  // ========================================

  const guard = (role, el) => {
    return user?.role === role
      ? el
      : <Navigate to="/" />;
  };


  // ========================================
  // APP LAYOUT AND NAVIGATION
  // ========================================

  return (
    <>

      {/* Header */}
      <header>

        <h1>SwiftDrop</h1>

        <nav>

          {user ? (

            <>
              <span>{user.name}</span>

              <button onClick={logout}>
                Log out
              </button>
            </>

          ) : (

            <>
              <Link to="/">
                Log in
              </Link>

              <Link to="/register">
                Sign up
              </Link>

              <Link to="/apply">
                Apply to become a rider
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

          <Route
            path="/"
            element={
              user
                ? <Navigate to={`/${user.role}`} />
                : page(
                    'Send parcels across Kathmandu',

                    <Form
                      fields={base.filter(f =>
                        ['email', 'password'].includes(f[0])
                      )}
                      button="Log in"
                      onSubmit={login}
                    />
                  )
            }
          />


          {/* ================================= */}
          {/* CUSTOMER REGISTRATION PAGE */}
          {/* ================================= */}

          <Route
            path="/register"
            element={page(
              'Create customer account',

              <Form
                fields={base}
                button="Sign up"
                onSubmit={signup('/register')}
              />
            )}
          />


          {/* ================================= */}
          {/* RIDER APPLICATION PAGE */}
          {/* ================================= */}

          <Route
            path="/apply"
            element={page(
              'Apply to become a rider',

              <Form
                fields={[
                  ...base,

                  ['area', 'Your area', areas],

                  ['vehicle', 'Vehicle', [
                    'Motorbike',
                    'Scooter',
                    'Bicycle'
                  ]],

                  ['license', 'License or ID number']
                ]}
                button="Send application"
                onSubmit={signup('/apply')}
              />
            )}
          />


          {/* ================================= */}
          {/* CUSTOMER DASHBOARD */}
          {/* ================================= */}

          <Route
            path="/customer"
            element={guard(
              'customer',
              <Customer />
            )}
          />


          {/* ================================= */}
          {/* RIDER DASHBOARD */}
          {/* ================================= */}

          <Route
            path="/rider"
            element={guard(
              'rider',
              <Rider />
            )}
          />


          {/* ================================= */}
          {/* ADMIN DASHBOARD */}
          {/* ================================= */}

          <Route
            path="/admin"
            element={guard(
              'admin',
              <Admin />
            )}
          />


          {/* ================================= */}
          {/* INVALID ROUTES */}
          {/* ================================= */}

          <Route
            path="*"
            element={<Navigate to="/" />}
          />

        </Routes>

      </main>

    </>
  );
}


// ==========================================
// RENDER REACT APPLICATION
// ==========================================

createRoot(
  document.getElementById('root')
).render(

  <BrowserRouter>
    <App />
  </BrowserRouter>

);
