import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import Icon from "../components/Icon.jsx";

export default function Account() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function onLogout() {
    await logout();
    navigate("/", { replace: true });
  }

  return (
    <div className="account">
      <h1 className="page-title">Your account</h1>
      <div className="card account-card">
        <div className="avatar" aria-hidden="true">
          {user.email[0].toUpperCase()}
        </div>
        <div>
          <p className="account-email">{user.email}</p>
          <p className="muted small">Member since {new Date(user.created_at).toLocaleDateString(undefined, { dateStyle: "long" })}</p>
        </div>
      </div>
      <div className="account-actions">
        <Link to="/history" className="btn btn-ghost btn-lg btn-block">
          <Icon name="history" size={18} /> View my history
        </Link>
        <button type="button" className="btn btn-ghost btn-lg btn-block btn-danger-text" onClick={onLogout}>
          <Icon name="logout" size={18} /> Sign out
        </button>
      </div>
    </div>
  );
}
