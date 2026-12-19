import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001";

const QuestionBank = () => {
  const navigate = useNavigate();

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [topic, setTopic] = useState("");
  const [solvedStatus, setSolvedStatus] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");
        const token = localStorage.getItem("token");
        const params = new URLSearchParams({ limit: "50" });
        if (search.trim()) params.set("search", search.trim());
        if (difficulty) params.set("difficulty", difficulty);
        if (topic.trim()) params.set("topic", topic.trim());
        if (solvedStatus) params.set("solvedStatus", solvedStatus);

        const response = await fetch(`${API_URL}/api/questions?${params.toString()}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to fetch questions");
        }

        const questionList = Array.isArray(data.questions)
          ? data.questions
          : Array.isArray(data.data)
            ? data.data
            : Array.isArray(data.results)
              ? data.results
              : Array.isArray(data)
                ? data
                : [];

        if (!cancelled) setQuestions(questionList);
      } catch (err) {
        if (!cancelled) setError(err.message || "Something went wrong");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, difficulty, topic, solvedStatus]);

  const hasFilters = Boolean(search || difficulty || topic || solvedStatus);

  const clearFilters = () => {
    setSearch("");
    setDifficulty("");
    setTopic("");
    setSolvedStatus("");
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>Question Bank</h1>
          <p style={styles.subtitle}>
            Practice coding questions and improve your problem-solving skills.
          </p>
        </div>

        <button style={styles.backButton} onClick={() => navigate("/student")}>
          Back to Dashboard
        </button>
      </div>

      <div style={styles.filtersBar}>
        <input
          style={styles.filterInput}
          type="search"
          placeholder="Search by title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          style={styles.filterSelect}
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          aria-label="Filter by difficulty"
        >
          <option value="">All difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <input
          style={styles.filterInput}
          type="text"
          placeholder="Topic (e.g. arrays)"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <select
          style={styles.filterSelect}
          value={solvedStatus}
          onChange={(e) => setSolvedStatus(e.target.value)}
          aria-label="Filter by solved status"
        >
          <option value="">All status</option>
          <option value="solved">Solved</option>
          <option value="unsolved">Unsolved</option>
        </select>
        {hasFilters && (
          <button style={styles.clearButton} onClick={clearFilters}>
            Clear
          </button>
        )}
      </div>

      {error ? (
        <div style={styles.emptyBox}>
          <p style={styles.error}>{error}</p>
          <button style={styles.backButton} onClick={() => window.location.reload()}>
            Try Again
          </button>
        </div>
      ) : loading ? (
        <div style={styles.emptyBox}>
          <p>Loading questions...</p>
        </div>
      ) : questions.length === 0 ? (
        <div style={styles.emptyBox}>
          <h2>No questions found</h2>
          <p>
            {hasFilters
              ? "Try adjusting or clearing your filters."
              : "Questions will appear here once they are published."}
          </p>
        </div>
      ) : (
        <div style={styles.grid}>
          {questions.map((question) => (
            <div key={question._id || question.id} style={styles.card}>
              <div style={styles.cardTop}>
                <span style={question.isSolved ? styles.solvedBadge : styles.questionNumber}>
                  {question.isSolved ? "✓ Solved" : "Practice"}
                </span>

                <span
                  style={{
                    ...styles.difficulty,
                    ...(question.difficulty === "easy"
                      ? styles.easy
                      : question.difficulty === "hard"
                        ? styles.hard
                        : styles.medium),
                  }}
                >
                  {question.difficulty || "Medium"}
                </span>
              </div>

              <h2 style={styles.cardTitle}>
                {question.title || "Untitled Question"}
              </h2>

              <p style={styles.description}>
                {question.description || "No description available."}
              </p>

              <p style={styles.acceptanceText}>
                {question.acceptanceRate !== null && question.acceptanceRate !== undefined
                  ? `Acceptance: ${question.acceptanceRate}%`
                  : "No submissions yet"}
              </p>

              {Array.isArray(question.topics) && question.topics.length > 0 && (
                <div style={styles.topics}>
                  {question.topics.map((t, index) => (
                    <button
                      type="button"
                      key={index}
                      style={styles.topic}
                      onClick={() => setTopic(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}

              <button
                style={styles.solveButton}
                onClick={() =>
                  navigate(`/student/coding/${question._id || question.id}`)
                }
              >
                {question.isSolved ? "Solve Again" : "Solve Question"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

//style of cards and quesion stored in the same file using function

const styles = {
  container: {
    padding: "35px",
    minHeight: "100%",
    background: "#f7f8fc",
  },

  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "20px",
    marginBottom: "30px",
  },

  title: {
    margin: 0,
    fontSize: "36px",
    color: "#111827",
  },

  subtitle: {
    marginTop: "8px",
    color: "#6b7280",
    fontSize: "16px",
  },

  backButton: {
    padding: "10px 18px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    background: "white",
    cursor: "pointer",
    fontSize: "14px",
  },

  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
    gap: "22px",
  },

  card: {
    background: "white",
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "24px",
    boxShadow: "0 3px 10px rgba(0, 0, 0, 0.04)",
  },

  cardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "18px",
  },

  questionNumber: {
    color: "#6b7280",
    fontSize: "13px",
    textTransform: "uppercase",
    fontWeight: "600",
  },

  difficulty: {
    padding: "5px 10px",
    borderRadius: "20px",
    fontSize: "12px",
    fontWeight: "600",
    textTransform: "capitalize",
  },

  easy: {
    background: "#dcfce7",
    color: "#166534",
  },

  medium: {
    background: "#fef3c7",
    color: "#92400e",
  },

  hard: {
    background: "#fee2e2",
    color: "#991b1b",
  },

  cardTitle: {
    margin: "0 0 12px",
    fontSize: "21px",
    color: "#111827",
  },

  description: {
    color: "#6b7280",
    lineHeight: "1.6",
    minHeight: "70px",
    fontSize: "14px",
  },

  topics: {
    display: "flex",
    flexWrap: "wrap",
    gap: "7px",
    margin: "18px 0",
  },

  topic: {
    background: "#eef2ff",
    color: "#4338ca",
    padding: "5px 9px",
    borderRadius: "5px",
    fontSize: "12px",
    border: "none",
    cursor: "pointer",
  },

  filtersBar: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    marginBottom: "22px",
    alignItems: "center",
  },

  filterInput: {
    flex: "1 1 180px",
    padding: "10px 12px",
    borderRadius: "8px",
    border: "1px solid #d1d5db",
    fontSize: "14px",
    background: "white",
  },

  filterSelect: {
    padding: "10px 12px",
    borderRadius: "8px",
    border: "1px solid #d1d5db",
    fontSize: "14px",
    background: "white",
  },

  clearButton: {
    padding: "10px 14px",
    borderRadius: "8px",
    border: "1px solid #d1d5db",
    background: "#f3f4f6",
    cursor: "pointer",
    fontSize: "14px",
  },

  solvedBadge: {
    color: "#166534",
    background: "#dcfce7",
    padding: "4px 9px",
    borderRadius: "20px",
    fontSize: "12px",
    fontWeight: "600",
  },

  acceptanceText: {
    fontSize: "12px",
    color: "#6b7280",
    margin: "8px 0 0",
  },

  solveButton: {
    width: "100%",
    marginTop: "12px",
    padding: "11px",
    border: "none",
    borderRadius: "7px",
    background: "#111827",
    color: "white",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "600",
  },

  emptyBox: {
    background: "white",
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "40px",
    textAlign: "center",
  },

  error: {
    color: "#dc2626",
    marginBottom: "20px",
  },
};

export default QuestionBank;
