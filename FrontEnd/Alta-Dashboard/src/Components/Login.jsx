import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { motion } from "framer-motion";
import { FiCode, FiMail, FiLock, FiArrowRight, FiCheckCircle, FiAlertCircle, FiUser } from "react-icons/fi";
import "./Auth.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001";

const Login = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const TEST_STUDENT = {
    email: "test@example.com",
    password: "Test@12345",
  };

  // Option 1: no backend needed, UI-only testing
  const handleDummyLogin = () => {
    const dummyUser = {
      _id: "dummy-student-id",
      name: "Test Student",
      email: TEST_STUDENT.email,
      role: "student",
    };

    localStorage.setItem("token", "dummy-token");
    setUser(dummyUser);
    navigate("/student");
  };

  // Option 2: real backend login with test credentials
  const handleTestStudentLogin = () => {
    setEmail(TEST_STUDENT.email);
    setPassword(TEST_STUDENT.password);
    // Wait one tick so state updates, then submit
    setTimeout(() => {
      document.querySelector(".auth-card form")?.requestSubmit();
    }, 0);
  };
  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/api/auth/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        },
      );

      const responseText = await response.text();

      let data;

      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error(
          `Backend returned an invalid response. Status: ${response.status}`,
        );
      }

      console.log("Login response:", response.status, data);

      if (!response.ok) {
        setError(data.message || `Login failed. Status: ${response.status}`);
        return;
      }

      if (!data.token || !data.user) {
        setError("Login response is missing token or user information.");
        return;
      }

      localStorage.setItem("token", data.token);
      setUser(data.user);

      if (data.user.role === "student") {
        navigate("/student");
      } else if (data.user.role === "faculty") {
        navigate("/faculty");
      } else if (data.user.role === "admin") {
        navigate("/admin");
      } else {
        navigate("/");
      }
    } catch (error) {
      console.error("Login error:", error.message);
      setError(error.message || "Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <motion.div className="auth-card" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: "easeOut" }}>
        <div className="auth-aside">
          <div className="auth-aside-orb auth-orb-one" />
          <div className="auth-aside-orb auth-orb-two" />
          <div className="auth-aside-brand"><FiCode /> <span>CodeForge</span></div>
          <div className="auth-aside-copy">
            <span className="auth-eyebrow">CODE. THINK. SOLVE.</span>
            <h2>Turn practice into progress.</h2>
            <p>Pick up where you left off and keep building your problem-solving skills.</p>
            <div className="auth-aside-note"><FiCheckCircle /> Your next challenge is waiting</div>
          </div>
          <div className="auth-code-sample"><span>01</span> <i>const</i> nextStep = <b>solve</b>();<br /><span>02</span> <i>return</i> growth;</div>
        </div>
        <div className="auth-form-panel">
        <div className="auth-logo">
          <span><FiCode /></span> CodeForge
        </div>

        <h2>Welcome Back</h2>
        <p className="auth-subtitle">Login to continue solving problems.</p>

        {error && <motion.p className="auth-error" initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }}><FiAlertCircle /> {error}</motion.p>}
        <form onSubmit={handleLogin}>
          <label htmlFor="login-email">Email</label>

          <div className="auth-input-wrap"><FiMail /><input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          /></div>

          <label htmlFor="login-password">Password</label>

          <div className="auth-input-wrap"><FiLock /><input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          /></div>

          <div className="forgot">
            <a href="/forgot-password">Forgot Password?</a>
          </div>

          <motion.button type="submit" className="auth-btn" disabled={loading} whileHover={{ y: -1 }} whileTap={{ scale: 0.99 }}>
            {loading ? "Logging in..." : "Login"}
            {!loading && <FiArrowRight />}
          </motion.button>
        </form>

        <div className="divider">
          <span>OR</span>
        </div>

        <button
          className="google-btn"
          onClick={() => {
            window.location.href = `${API_URL}/api/auth/google`;
          }}
        >
          <span className="google-mark">G</span> Continue with Google
        </button>
        {import.meta.env.DEV && (
          <div
            style={{
              marginTop: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <button
              type="button"
              className="google-btn"
              onClick={handleDummyLogin}
            >
              <FiUser /> Quick Student Login (mock)
            </button>
            <button
              type="button"
              className="google-btn"
              onClick={handleTestStudentLogin}
            >
              <FiCheckCircle /> Login as Test Student (real)
            </button>
          </div>
        )}

        <p className="auth-bottom">
          Don't have an account?
          <a href="/register"> Register</a>
        </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
