import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { FiCode, FiUser, FiMail, FiLock, FiArrowRight, FiCheckCircle, FiAlertCircle } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import "./Auth.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001";

const Register = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (event) => {
    setFormData({
      ...formData,
      [event.target.name]: event.target.value,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    try {
      setLoading(true);

      //sending the post request to the backend api for the register
      const response = await fetch(
        `${API_URL}/api/auth/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({       
            name: formData.name,
            email: formData.email,
            password: formData.password,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Registration failed");
      }

      // Public registration creates student accounts; establish their session using the existing login API.
      const loginResponse = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.email.trim(), password: formData.password }),
      });
      const loginData = await loginResponse.json();
      if (!loginResponse.ok || !loginData.token || !loginData.user) {
        throw new Error(loginData.message || "Account created, but automatic sign-in failed. Please log in.");
      }
      localStorage.setItem("token", loginData.token);
      setUser(loginData.user);
      navigate("/student", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    window.location.href = `${API_URL}/api/auth/google`;
  };

  return (
    <div className="auth-page">
      <motion.div className="auth-card" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: "easeOut" }}>
        <div className="auth-aside">
          <div className="auth-aside-orb auth-orb-one" />
          <div className="auth-aside-orb auth-orb-two" />
          <div className="auth-aside-brand"><FiCode /> <span>CodeForge</span></div>
          <div className="auth-aside-copy">
            <span className="auth-eyebrow">YOUR NEXT CHAPTER</span>
            <h2>Build your skills, one solution at a time.</h2>
            <p>Practice real coding problems and keep your progress moving forward.</p>
            <div className="auth-aside-note"><FiCheckCircle /> A focused space to learn by doing</div>
          </div>
          <div className="auth-code-sample"><span>01</span> <i>function</i> solve() {'{'}<br /><span>02</span> &nbsp; return <b>progress</b>;<br /><span>03</span> {'}'}</div>
        </div>
        <div className="auth-form-panel">
        <div className="auth-logo">
          <span><FiCode /></span> CodeForge
        </div>

        <h2>Create Account</h2>

        <p className="auth-subtitle">Start your coding journey today.</p>

        {error && <motion.p className="auth-error" initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }}><FiAlertCircle /> {error}</motion.p>}

        <form onSubmit={handleSubmit}>
          <label htmlFor="register-name">Name</label>
          <div className="auth-input-wrap"><FiUser /><input id="register-name" type="text" name="name" autoComplete="name" placeholder="Enter your name" value={formData.name} onChange={handleChange} required /></div>

          <label htmlFor="register-email">Email</label>
          <div className="auth-input-wrap"><FiMail /><input id="register-email" type="email" name="email" autoComplete="email" placeholder="you@example.com" value={formData.email} onChange={handleChange} required /></div>

          <label htmlFor="register-password">Password</label>
          <div className="auth-input-wrap"><FiLock /><input id="register-password" type="password" name="password" autoComplete="new-password" placeholder="Create a password" value={formData.password} onChange={handleChange} required /></div>

          <label htmlFor="register-confirm-password">Confirm password</label>
          <div className="auth-input-wrap"><FiLock /><input id="register-confirm-password" type="password" name="confirmPassword" autoComplete="new-password" placeholder="Confirm your password" value={formData.confirmPassword} onChange={handleChange} required /></div>

          <motion.button type="submit" className="auth-btn" disabled={loading} whileHover={{ y: -1 }} whileTap={{ scale: 0.99 }}>
            {loading ? "Creating Account..." : "Create Account"}
            {!loading && <FiArrowRight />}
          </motion.button>
        </form>

        <div className="divider">
          <span>OR</span>
        </div>

        <button
          type="button"
          className="google-btn"
          onClick={handleGoogleLogin}
        >
          Continue with Google
        </button>

        <p className="auth-bottom">
          Already have an account?
          <a href="/login"> Login</a>
        </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Register;
