import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FiArrowLeft, FiBookOpen, FiCheckCircle, FiClock, FiCode, FiList } from "react-icons/fi";
import CodeRunner from "./CodeRunner";
import "./CodingPlatform.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001";
const FINAL_STATUSES = new Set(["accepted", "wrong_answer", "runtime_error", "compilation_error", "time_limit_exceeded", "failed"]);

const CodingPlatform = () => {
  const { questionId } = useParams();

  const [question, setQuestion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submissions, setSubmissions] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState(null);
  const [showSubmissionHistory, setShowSubmissionHistory] = useState(false);

  const fetchSubmissions = async () => {
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(
        `${API_URL}/api/submissions/question/${questionId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const data = await response.json();
      if (response.ok) setSubmissions(data);
    } catch (err) {
      console.error("Failed to fetch submissions:", err.message);
    }
  };

  useEffect(() => {
    if (!result?._id || FINAL_STATUSES.has(result.status)) return undefined;
    let timer;
    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(`${API_URL}/api/submissions/${result._id}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Status check failed");
        if (cancelled) return;
        setResult(data);
        if (FINAL_STATUSES.has(data.status)) {
          setSubmitting(false);
          fetchSubmissions();
        } else {
          timer = setTimeout(poll, 1500);
        }
      } catch (err) {
        console.error("Submission status polling failed:", err.message);
        if (!cancelled) timer = setTimeout(poll, 3000);
      }
    };
    timer = setTimeout(poll, 1000);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [result?._id, result?.status]);

  useEffect(() => {
    const fetchQuestion = async () => {
      try {
        const token = localStorage.getItem("token");

        const response = await fetch(`${API_URL}/api/questions/${questionId}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to fetch question");
        }

        setQuestion(data.question);
      } catch (err) {
        setError(err.message || "Unable to load question");
      } finally {
        setLoading(false);
      }
    };

    fetchQuestion();
  }, [questionId]);

  if (loading) {
    return (
      <div className="coding-page">
        <h2>Loading question...</h2>
      </div>
    );
  }

  if (error) {
    return (
      <div className="coding-page">
        <div className="coding-error">{error}</div>
      </div>
    );
  }

  const handleCodeSubmit = async ({ code, language }) => {
    if (submitting) return;

    if (!code.trim()) {
      setShowSubmissionHistory(true);
      setSubmitError("Please write some code before submitting.");
      return;
    }

    setSubmitting(true);
    setShowSubmissionHistory(true);
    fetchSubmissions();
    setResult({ status: "pending", result: "Waiting for execution..." });
    setSubmitError("");

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(
        `${API_URL}/api/submissions/question/${questionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            "x-idempotency-key": window.crypto.randomUUID(),
          },
          body: JSON.stringify({
            language,
            code,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        setSubmitError(data.message || "Submission failed");
        setResult(null);
        setSubmitting(false);
        return;
      }

      setResult(data.submission);

    } catch {
      setSubmitError("Unable to submit code. Check whether the backend is running.");
      setResult(null);
      setSubmitting(false);
    }
  };

  if (!question) {
    return (
      <div className="coding-page">
        <div className="coding-error">Question not found.</div>
      </div>
    );
  }

  return (
    <div className="coding-page">
      <header className="coding-topbar">
        <div className="coding-topbar-left">
          <Link to="/student/questions" className="coding-back-link" aria-label="Back to question bank"><FiArrowLeft /></Link>
          <span className="coding-brand"><FiCode /> CodeForge <b>AI</b></span>
          <span className="coding-topbar-divider" />
          <span className="coding-topbar-section">Workspace</span>
        </div>
        <div className="coding-topbar-question"><span>QUESTION</span><strong>{question.title}</strong></div>
        <span className={`coding-difficulty ${question.difficulty || "medium"}`}>{question.difficulty || "Medium"}</span>
      </header>
      <div className="coding-layout">
        {/* Question */}
        <section className="problem-card">
          <div className="problem-heading"><span className="problem-heading-icon"><FiBookOpen /></span><div><span className="coding-section-kicker">PROBLEM</span><h2>{question.title}</h2></div></div>

          <div className="problem-description">{question.description}</div>

          {question.constraints && (
            <>
              <h3><FiList /> Constraints</h3>
              <p>{question.constraints}</p>
            </>
          )}

          {question.inputFormat && (
            <>
              <h3><FiArrowLeft /> Input Format</h3>
              {question.inputSize && <p className="input-size-note">Input size: {question.inputSize}</p>}
              <p>{question.inputFormat}</p>
            </>
          )}

          {question.outputFormat && (
            <>
              <h3><FiArrowLeft /> Output Format</h3>
              <p>{question.outputFormat}</p>
            </>
          )}

          {question.sampleInput && (
            <>
              <h3><FiCode /> Sample Input</h3>

              <pre>{question.sampleInput}</pre>
            </>
          )}

          {question.sampleOutput && (
            <>
              <h3><FiCheckCircle /> Sample Output</h3>
              <pre>{question.sampleOutput}</pre>
            </>
          )}

          {question.explanation && (
            <>
              <h3><FiBookOpen /> Explanation</h3>
              <p>{question.explanation}</p>
            </>
          )}
        </section>

        {/* Monaco + Judge0 */}
        <section className="editor-card">
          <CodeRunner question={question} onSubmit={handleCodeSubmit} submitting={submitting} />
        </section>

        {/* Submissions History */}
        {showSubmissionHistory && <section className="history-card">
          <div className="history-heading"><div><span className="coding-section-kicker">YOUR ATTEMPTS</span><h2><FiClock /> Submission History</h2></div><span className="history-count">{submissions.length}</span></div>

          {submitError && (
            <div className="coding-error">{submitError}</div>
          )}

          {submitting && (
            <div className="submission-status">
              <p>Submitting code... Status: {result?.status || "Processing"}</p>
            </div>
          )}

          {result && (
            <div className={`submission-result ${result.status === "accepted" ? "success" : "error"}`}>
              <h3>Last Submission: {result.status === "pending" ? "Queued" : result.status === "running" ? "Running" : result.result || result.status}</h3>
              <p>{result.passedTestCases ?? 0} / {result.totalTestCases ?? 0} test cases passed</p>
              {result.executionTime > 0 && <p>Execution time: {result.executionTime} ms</p>}
              {result.memoryUsed > 0 && <p>Memory: {result.memoryUsed} KB</p>}
              {result.errorMessage && <pre>{result.errorMessage}</pre>}
            </div>
          )}

          <div className="submissions-list">
            {submissions.map((sub, index) => (
              <div key={sub._id || index} className="submission-item">
                <span className="sub-lang">{sub.language}</span>
                <span
                  className={`sub-status ${sub.status === "accepted" ? "success" : "error"}`}
                >
                  {sub.status === "pending" ? "Queued" : sub.status === "running" ? "Running" : sub.result || sub.status}
                </span>
                <span>{sub.passedTestCases ?? 0} / {sub.totalTestCases ?? 0}</span>
                <span className="sub-time">
                  {new Date(sub.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
            {submissions.length === 0 && !submitting && !result && (
              <p>No submissions yet.</p>
            )}
          </div>
        </section>}
      </div>
    </div>
  );
};

export default CodingPlatform;
