import { Routes, Route, NavLink, Outlet } from "react-router-dom";
import Home from "./pages/Home.jsx";
import FoundStudies from "./pages/FoundStudies.jsx";
import "./App.css";

function Layout() {
  return (
    <div className="shell">
      <header className="top">
        <NavLink to="/" className="brand">
          <span className="brand-mark" aria-hidden />
          <span>
            <span className="brand-title">Article Authenticator</span>
            <span className="brand-sub">Scholarly sources, grouped by field</span>
          </span>
        </NavLink>
        <nav className="nav">
          <NavLink to="/" end className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Discover
          </NavLink>
          <NavLink to="/found" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Found studies
          </NavLink>
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/found" element={<FoundStudies />} />
      </Route>
    </Routes>
  );
}
