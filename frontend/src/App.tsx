
import { useEffect, useState, type FormEvent } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  Link,
  useLocation,
  useParams,
} from 'react-router-dom';
import {
  ShieldCheck,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  FileText,
  Search,
  PlusCircle,
  LogOut,
  LoaderCircle,
} from 'lucide-react';
import axios from 'axios';
import api from './lib/api';
import SearchPermits from './pages/SearchPermits';
import RegisterPermit from './pages/RegisterPermit';
import PublicPermitVerification from './pages/PublicPermitVerification';
import './App.css';

interface AdminUser {
  id: number;
  email: string;
  name: string;
}

function Login({
  onLogin,
}: {
  onLogin: (user: AdminUser) => void;
}) {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/login', {
        email: email.trim(),
        password,
      });

      onLogin(response.data.user);
      navigate('/');
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
          'Unable to connect to WorkPass. Please try again.'
        );
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <div className="brand-content">
          <div className="brand-logo">
            <ShieldCheck size={34} strokeWidth={2.2} />
            <span>AjeerHr</span>
          </div>

          <div className="brand-message">
            <span className="eyebrow">PERMIT MANAGEMENT SYSTEM</span>
            <h1>Manage permits.<br />With confidence.</h1>
            <p>
              A centralized workspace to register, search and
              verify your workforce permits.
            </p>
          </div>

          <div className="brand-footer">
            Secure administration · Simple permit management
          </div>
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-card">
          <div className="mobile-brand">
            <ShieldCheck size={30} />
            <span>AjeerHr</span>
          </div>

          <div className="login-heading">
            <span className="eyebrow">ADMINISTRATOR ACCESS</span>
            <h2>Welcome back</h2>
            <p>Sign in to continue to your AjeerHr account.</p>
          </div>

          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Email address</label>

            <div className="login-input">
              <Mail size={19} />
              <input
                id="email"
                type="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </div>

            <label htmlFor="password">Password</label>

            <div className="login-input">
              <LockKeyhole size={19} />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>

            {error && (
              <div className="login-error" role="alert">
                {error}
              </div>
            )}

            <button
              className="login-button"
              type="submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <LoaderCircle className="spin" size={19} />
                  Signing in...
                </>
              ) : (
                'Sign in to AjeerHr'
              )}
            </button>
          </form>

          <div className="login-security">
            <LockKeyhole size={15} />
            Authorized administrator access only
          </div>
        </div>
      </section>
    </main>
  );
}

function Dashboard({
  user,
  onLogout,
}: {
  user: AdminUser;
  onLogout: () => void;
}) {
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);

    try {
      await api.post('/auth/logout');
    } finally {
      onLogout();
    }
  }

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <Link to="/" className="dashboard-logo">
          <ShieldCheck size={30} />
          <span>AjeerHr</span>
        </Link>

        <div className="dashboard-user">
          <div className="user-info">
            <strong>{user.name}</strong>
            <span>Administrator</span>
          </div>

          <button
            className="logout-button"
            onClick={logout}
            disabled={loggingOut}
          >
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </header>

      <main className="dashboard-content">
        <span className="eyebrow">ADMINISTRATION</span>
        <h1>Welcome, {user.name}</h1>
        <p className="dashboard-description">
          Manage your workforce permits from one place.
        </p>

        <div className="dashboard-cards">
          <Link to="/search" className="dashboard-card">
            <div className="dashboard-card-icon blue">
              <Search size={25} />
            </div>
            <h3>Search Permits</h3>
            <p>Find existing permits using an employee's Iqama number.</p>
            <span className="card-link">Search permits →</span>
          </Link>

          <Link to="/register" className="dashboard-card">
            <div className="dashboard-card-icon orange">
              <PlusCircle size={25} />
            </div>
            <h3>Register Permit</h3>
            <p>Register an employee and create a new permit document.</p>
            <span className="card-link">Create permit →</span>
          </Link>
        </div>

        <div className="dashboard-note">
          <FileText size={20} />
          <div>
            <strong>AjeerHr Permit Management</strong>
            <p>Search, register and generate permit documents.</p>
          </div>
        </div>
      </main>
    </div>
  );
}

function AppContent() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;

    api.get('/auth/me')
      .then((response) => {
        if (active) setUser(response.data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (checkingSession) {
    return (
      <div className="loading-screen">
        <LoaderCircle className="spin" size={32} />
        <span>Loading AjeerHr...</span>
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          user
            ? <Navigate to="/" replace />
            : <Login onLogin={setUser} />
        }
      />

      <Route
        path="/"
        element={
          user
            ? <Dashboard user={user} onLogout={() => setUser(null)} />
            : <Navigate to="/login" replace />
        }
      />

      <Route
        path="/search"
        element={
          user
            ? <SearchPermits />
            : <Navigate to="/login" replace />
        }
      />

      <Route
  path="/register"
  element={
    user
      ? <RegisterPermit />
      : <Navigate to="/login" replace />
  }
/>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function PublicPermitRoute() {
  const { token } = useParams<{ token: string }>();

  if (!token) {
    return <div>Invalid verification link.</div>;
  }

  return <PublicPermitVerification token={token} />;
}

function AppRouter() {
  const location = useLocation();

  // Public QR verification bypasses administrator authentication.
  if (location.pathname.startsWith('/verify/')) {
    return (
      <Routes>
        <Route
          path="/verify/:token"
          element={<PublicPermitRoute />}
        />
        <Route
          path="*"
          element={<Navigate to="/login" replace />}
        />
      </Routes>
    );
  }

  return <AppContent />;
}

function App() {
  return (
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
  );
}

export default App;
