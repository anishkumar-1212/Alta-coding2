import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { FiArrowRight, FiBookOpen, FiCode, FiLayers, FiSearch, FiTrendingUp } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import "./StudentDashboard.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001";

const StudentDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState([]);
  const [questionCount, setQuestionCount] = useState(0);
  const [dashboard, setDashboard] = useState({
    solvedCount: 0,
    attemptedCount: 0,
    totalAvailable: 0,
    currentStreak: 0,
    longestStreak: 0,
    recentSubmissions: [],
    heatmap: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadData = async () => {
      try {
        const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
        const [qResponse, dResponse] = await Promise.all([
          fetch(`${API_URL}/api/questions/?limit=4`, { headers }),
          fetch(`${API_URL}/api/practice/dashboard`, { headers }),
        ]);

        const qData = await qResponse.json();
        if (!qResponse.ok) throw new Error(qData.message || "Could not load your practice set");

        const dData = dResponse.ok ? await dResponse.json() : null;

        if (!cancelled) {
          setQuestions(Array.isArray(qData.questions) ? qData.questions.slice(0, 3) : []);
          setQuestionCount(Number(qData.count) || qData.questions?.length || 0);
          if (dData) {
            setDashboard({
              solvedCount: dData.solvedCount || 0,
              attemptedCount: dData.attemptedCount || 0,
              totalAvailable: dData.totalAvailable ?? (Number(qData.count) || 0),
              currentStreak: dData.currentStreak || 0,
              longestStreak: dData.longestStreak || 0,
              recentSubmissions: Array.isArray(dData.recentSubmissions)
                ? dData.recentSubmissions
                : [],
              heatmap: Array.isArray(dData.heatmap) ? dData.heatmap : [],
            });
          }
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || "Could not load questions");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadData();
    return () => { cancelled = true; };
  }, []);

  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";
  const filteredQuestions = questions.filter((question) =>
    `${question.title || ""} ${(question.topics || []).join(" ")} ${question.difficulty || ""}`
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase()),
  );

  return (
    <div className="student-dashboard">
      <motion.section className="student-welcome" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className="welcome-copy">
          <span className="student-eyebrow">STUDENT WORKSPACE</span>
          <h1>Good to see you, {firstName}<span className="welcome-period">.</span></h1>
          <p>Small steps make strong problem solvers. Pick a challenge and keep your momentum going.</p>
          <Link to="/student/questions" className="student-primary-action">Explore questions <FiArrowRight /></Link>
          <label className="student-search" htmlFor="student-question-search">
            <FiSearch aria-hidden="true" />
            <input id="student-question-search" type="search" placeholder="Search questions or topics" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
            {searchTerm && <button type="button" onClick={() => setSearchTerm("")} aria-label="Clear search">×</button>}
          </label>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="welcome-art-ring" />
          <div className="welcome-code-window"><div className="welcome-window-top"><i /><i /><i /><span>your-next-step.js</span></div><code><b>const</b> practice = <em>"progress"</em>;<br /><b>while</b> (curious) {'{'}<br />&nbsp;&nbsp;keepSolving();<br />{'}'}</code></div>
          <span className="welcome-spark spark-one">✦</span><span className="welcome-spark spark-two">✧</span>
        </div>
      </motion.section>

      <section className="student-stats" aria-label="Your learning overview">
        <motion.article className="student-stat-card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
          <span className="student-stat-icon blue"><FiLayers /></span><div><p>Questions solved</p><strong>{loading ? "—" : `${dashboard.solvedCount} / ${dashboard.totalAvailable || questionCount}`}</strong><small>{dashboard.attemptedCount} attempted</small></div>
        </motion.article>
        <motion.article className="student-stat-card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <span className="student-stat-icon violet"><FiTrendingUp /></span><div><p>Current streak</p><strong>{loading ? "—" : `${dashboard.currentStreak} day${dashboard.currentStreak === 1 ? "" : "s"}`}</strong><small>Best: {dashboard.longestStreak} day{dashboard.longestStreak === 1 ? "" : "s"}</small></div>
        </motion.article>
        <motion.article className="student-stat-card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
          <span className="student-stat-icon mint"><FiCode /></span><div><p>Recent attempts</p><strong>{loading ? "—" : dashboard.recentSubmissions.length}</strong><small>{user?.email || "Your CodeForge profile"}</small></div>
        </motion.article>
      </section>

      {!loading && dashboard.heatmap.length > 0 && (
        <section className="student-panel" style={{ marginTop: "20px", padding: "20px" }}>
          <div className="student-panel-heading">
            <div>
              <span className="student-eyebrow">ACTIVITY (LAST 12 WEEKS)</span>
              <h2>Practice heatmap</h2>
            </div>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(14, minmax(12px, 1fr))",
              gap: "6px",
              marginTop: "12px",
            }}
          >
            {dashboard.heatmap.map((cell) => {
              const bg =
                cell.count >= 4
                  ? "#15803d"
                  : cell.count >= 2
                    ? "#22c55e"
                    : cell.count === 1
                      ? "#86efac"
                      : "#e2e8f0";
              return (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.count} accepted`}
                  style={{
                    height: "14px",
                    borderRadius: "4px",
                    background: bg,
                  }}
                />
              );
            })}
          </div>
        </section>
      )}

      <section className="student-content-grid">
        <div className="student-panel practice-panel">
          <div className="student-panel-heading"><div><span className="student-eyebrow">PICK UP A CHALLENGE</span><h2>Recommended practice</h2></div><Link to="/student/questions" className="student-text-link">View all <FiArrowRight /></Link></div>
          {error ? <div className="student-empty-state"><FiSearch /><p>{error}</p><button onClick={() => window.location.reload()}>Try again</button></div> : loading ? <div className="student-question-skeleton"><i /><i /><i /></div> : filteredQuestions.length ? <div className="student-question-list">
            {filteredQuestions.map((question, index) => <motion.button key={question._id} className="student-question-row" onClick={() => navigate(`/student/coding/${question._id}`)} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.07 }} whileHover={{ x: 3 }}>
              <span className="student-question-icon"><FiCode /></span><span className="student-question-copy"><strong>{question.title}</strong><small>{question.topics?.slice(0, 2).join(" · ") || "Coding practice"}</small></span><span className={`student-difficulty ${question.difficulty || "medium"}`}>{question.difficulty || "Medium"}</span><FiArrowRight className="student-row-arrow" />
            </motion.button>)}
          </div> : <div className="student-empty-state"><FiBookOpen /><p>{searchTerm ? `No questions match “${searchTerm}”. Try another title or topic.` : "No questions have been published yet. Check back soon."}</p>{searchTerm && <button onClick={() => setSearchTerm("")}>Clear search</button>}</div>}
        </div>

        <aside className="student-panel student-side-panel">
          <span className="student-side-icon"><FiBookOpen /></span>
          <span className="student-eyebrow">RECENT SUBMISSIONS</span>
          {dashboard.recentSubmissions.length === 0 ? (
            <>
              <h2>Make today a practice day.</h2>
              <p>Browse the question bank, choose a difficulty, and submit your first solution.</p>
            </>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", margin: "10px 0 16px" }}>
              {dashboard.recentSubmissions.slice(0, 5).map((sub) => (
                <button
                  key={sub._id}
                  type="button"
                  onClick={() =>
                    sub.question?._id && navigate(`/student/coding/${sub.question._id}`)
                  }
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid rgba(148,163,184,0.3)",
                    background: "rgba(255,255,255,0.7)",
                    cursor: "pointer",
                    fontSize: "13px",
                    textAlign: "left",
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {sub.question?.title || "Question"}
                  </span>
                  <strong
                    style={{
                      color: sub.status === "accepted" ? "#15803d" : "#b91c1c",
                      fontSize: "11px",
                      textTransform: "uppercase",
                      flexShrink: 0,
                    }}
                  >
                    {String(sub.status || "").replace(/_/g, " ")}
                  </strong>
                </button>
              ))}
            </div>
          )}
          <Link to="/student/questions" className="student-secondary-action">Open question bank <FiArrowRight /></Link>
          <div className="student-side-decoration" aria-hidden="true">{'</>'}</div>
        </aside>
      </section>
    </div>
  );
};

export default StudentDashboard;
