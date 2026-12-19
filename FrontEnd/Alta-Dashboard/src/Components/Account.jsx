import "./Account.css";
import { Link, useNavigate } from "react-router-dom";
import { FiArrowLeft, FiLogOut, FiUser } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";

const Account = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const displayName = user?.name || "CodeForge user";
  const initials = displayName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="account-page">
      <Link to={user?.role === "faculty" ? "/faculty" : user?.role === "admin" ? "/admin" : "/student"} className="account-back"><FiArrowLeft /> Back to dashboard</Link>
      <h1>My Account</h1>
      <p className="account-subtitle">Manage your CodeForge profile and session.</p>
      
      <div className="account-card">
        <div className="profile">
          <div className="avatar">{initials || <FiUser />}</div>

          <div>
            <h2>{displayName}</h2>
            <p>{user?.email || "No email available"}</p>
          </div>
        </div>

        <hr />

        <div className="details">
          <div>
            <span>Name</span>
            <p>{displayName}</p>
          </div>

          <div>
            <span>Email</span>
            <p>{user?.email || "—"}</p>
          </div>

          <div>
            <span>Phone</span>
            <p>{user?.phone || "Not provided"}</p>
          </div>

          <div>
            <span>Account Type</span>
            <p className="account-role">{user?.role || "Student"}</p>
          </div>
        </div>

        <button className="edit-btn" type="button" disabled title="Profile editing is not available yet">Edit Profile</button>
        <button className="account-logout-btn" type="button" onClick={handleLogout}><FiLogOut /> Log out</button>
      </div>
    </div>
  );
};

export default Account;
