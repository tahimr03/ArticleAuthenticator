import { Routes, Route, NavLink, Outlet, Navigate, Link } from "react-router-dom";
import { RequireAuth, useAuth } from "./auth.jsx";
import Icon from "./components/Icon.jsx";
import Home from "./pages/Home.jsx";
import History from "./pages/History.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import Account from "./pages/Account.jsx";
import "./App.css";

const navClass = ({ isActive }) => (isActive ? "nav-link active" : "nav-link");
const tabClass = ({ isActive }) => (isActive ? "tab active" : "tab");

function Layout() {
  const { user } = useAuth();

  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Article Authenticator home">
          <img src="/favicon.svg" alt="" width="36" height="36" />
          <span className="brand-text">
            <span className="brand-title">Article Authenticator</span>
            <span className="brand-sub">Research you can trust</span>
          </span>
        </Link>

        <nav className="nav-desktop" aria-label="Main">
          <NavLink to="/" end className={navClass}>
            Search
          </NavLink>
          <NavLink to="/history" className={navClass}>
            My history
          </NavLink>
          {user ? (
            <NavLink to="/account" className={navClass}>
              <Icon name="user" size={16} /> Account
            </NavLink>
          ) : (
            <Link to="/login" className="btn btn-dark btn-sm">
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <main id="main" className="main">
        <Outlet />
      </main>

      <footer className="footer">
        Papers come from <a href="https://www.crossref.org" target="_blank" rel="noreferrer">Crossref</a> and{" "}
        <a href="https://www.semanticscholar.org" target="_blank" rel="noreferrer">Semantic Scholar</a>. Always read the
        original paper before relying on it.
      </footer>

      {/* Thumb-friendly tab bar on phones */}
      <nav className="tabbar" aria-label="Main">
        <NavLink to="/" end className={tabClass}>
          <Icon name="search" size={22} />
          <span>Search</span>
        </NavLink>
        <NavLink to="/history" className={tabClass}>
          <Icon name="history" size={22} />
          <span>History</span>
        </NavLink>
        <NavLink to={user ? "/account" : "/login"} className={tabClass}>
          <Icon name="user" size={22} />
          <span>{user ? "Account" : "Sign in"}</span>
        </NavLink>
      </nav>
    </div>
  );
}

function NotFound() {
  return (
    <div className="empty">
      <h1 className="page-title">Page not found</h1>
      <p className="muted">That page doesn't exist.</p>
      <Link to="/" className="btn btn-dark">
        Back to search
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route
          path="/history"
          element={
            <RequireAuth>
              <History />
            </RequireAuth>
          }
        />
        <Route
          path="/account"
          element={
            <RequireAuth>
              <Account />
            </RequireAuth>
          }
        />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/found" element={<Navigate to="/history" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
