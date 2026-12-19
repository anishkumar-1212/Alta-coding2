import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API_URL = `${import.meta.env.VITE_API_URL || "http://localhost:5001"}/api`;

const ManageTestCases = () => {
  const { questionId } = useParams();
  const navigate = useNavigate();

  const [question, setQuestion] = useState(null);
  const [testCases, setTestCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    input: "",
    expectedOutput: "",
    visibility: "sample",
    order: 0,
    explanation: "",
  });

  const [form, setForm] = useState({
    input: "",
    expectedOutput: "",
    visibility: "sample",
    order: 0,
    explanation: "",
  });

  const token = localStorage.getItem("token");

  const loadData = async () => {
    try {
      setLoading(true);
      setMessage("");

      const questionResponse = await fetch(
        `${API_URL}/questions/${questionId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const questionData = await questionResponse.json();

      if (!questionResponse.ok) {
        throw new Error(
          questionData.message || "Failed to load question"
        );
      }

      setQuestion(questionData.question || questionData);

      const testCaseResponse = await fetch(
        `${API_URL}/test-cases/question/${questionId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const testCaseData = await testCaseResponse.json();

      if (!testCaseResponse.ok) {
        if (testCaseResponse.status === 403 || testCaseResponse.status === 404) {
          setAccessDenied(true);
          setTestCases([]);
        }
        throw new Error(
          testCaseData.message || "Failed to load test cases"
        );
      }

      setAccessDenied(false);
      const loadedCases = Array.isArray(testCaseData)
        ? testCaseData
        : testCaseData.testCases || [];
      setTestCases(loadedCases);
      setForm((prev) => ({
        ...prev,
        order: loadedCases.length,
      }));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [questionId]);

  const handleChange = (event) => {
    setForm({
      ...form,
      [event.target.name]: event.target.value,
    });
  };

  const handleCreate = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setMessage("");

      const response = await fetch(
        `${API_URL}/test-cases/question/${questionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            input: form.input,
            expectedOutput: form.expectedOutput,
            visibility: form.visibility,
            order: Number(form.order),
            explanation: form.explanation,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to create test case"
        );
      }

      setMessage("Test case created successfully.");

      setForm({
        input: "",
        expectedOutput: "",
        visibility: "sample",
        order: testCases.length + 1,
        explanation: "",
      });

      await loadData();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (testCase) => {
    setEditingId(testCase._id);
    setEditForm({
      input: testCase.input ?? "",
      expectedOutput: testCase.expectedOutput ?? "",
      visibility: testCase.visibility || "sample",
      order: Number.isInteger(testCase.order) ? testCase.order : 0,
      explanation: testCase.explanation ?? "",
    });
    setMessage("");
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleEditChange = (event) => {
    setEditForm({
      ...editForm,
      [event.target.name]: event.target.value,
    });
  };

  const handleUpdate = async (event, testCaseId) => {
    event.preventDefault();

    try {
      setSaving(true);
      setMessage("");

      const response = await fetch(`${API_URL}/test-cases/${testCaseId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          input: editForm.input,
          expectedOutput: editForm.expectedOutput,
          visibility: editForm.visibility,
          order: Number(editForm.order),
          explanation: editForm.explanation,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update test case");
      }

      setEditingId(null);
      setMessage("Test case updated successfully.");
      await loadData();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async (testCase) => {
    const nextVisibility =
      testCase.visibility === "hidden" ? "sample" : "hidden";

    try {
      setSaving(true);
      setMessage("");

      const response = await fetch(`${API_URL}/test-cases/${testCase._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ visibility: nextVisibility }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update visibility");
      }

      setMessage(`Test case marked as ${nextVisibility}.`);
      await loadData();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= testCases.length) {
      return;
    }

    const reordered = [...testCases];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const orderedIds = reordered.map((tc) => tc._id);

    try {
      setReordering(true);
      setMessage("");

      const response = await fetch(
        `${API_URL}/test-cases/question/${questionId}/reorder`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orderedIds }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to reorder test cases");
      }

      setTestCases(
        Array.isArray(data.testCases) ? data.testCases : reordered,
      );
      setMessage("Test cases reordered successfully.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async (testCaseId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this test case?"
    );

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/test-cases/${testCaseId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to delete test case"
        );
      }

      setMessage("Test case deleted successfully.");
      await loadData();
    } catch (error) {
      setMessage(error.message);
    }
  };

  if (loading) {
    return (
      <div style={styles.page}>
        <h1>Manage Test Cases</h1>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <button
        style={styles.backButton}
        onClick={() => navigate("/faculty/questions")}
      >
        ← Back to Questions
      </button>

      <div style={styles.header}>
        <h1>Manage Test Cases</h1>

        {question && (
          <>
            <h2>{question.title}</h2>
            <p>{question.description}</p>
          </>
        )}
      </div>

      {message && <div style={styles.message}>{message}</div>}

      {!accessDenied && (
      <section style={styles.card}>
        <h2>Add Test Case</h2>

        <form onSubmit={handleCreate}>
          <label style={styles.label}>Input</label>

          <textarea
            style={styles.textarea}
            name="input"
            value={form.input}
            onChange={handleChange}
            placeholder={"Raw stdin passed to the program; leave empty if the program takes no input.\nTwo numbers: 3 8\nArray: 4\\n10 20 30 40\nLinked list: serialize values in traversal order, e.g. 1 2 3 4 (or one per line)."}
          />

          <label style={styles.label}>Expected Output</label>

          <textarea
            style={styles.textarea}
            name="expectedOutput"
            value={form.expectedOutput}
            onChange={handleChange}
            placeholder={"Expected stdout only, without labels or markdown.\nExample: 11"}
          />

          <label style={styles.label}>Visibility</label>

          <select
            style={styles.input}
            name="visibility"
            value={form.visibility}
            onChange={handleChange}
          >
            <option value="sample">
              Sample - visible to students
            </option>

            <option value="hidden">
              Hidden - not visible to students
            </option>
          </select>

          <label style={styles.label}>Order</label>

          <input
            style={styles.input}
            type="number"
            min="0"
            name="order"
            value={form.order}
            onChange={handleChange}
          />

          <label style={styles.label}>Explanation (optional)</label>

          <textarea
            style={styles.textarea}
            name="explanation"
            value={form.explanation}
            onChange={handleChange}
            placeholder="Explain this test case..."
          />

          <button
            style={styles.createButton}
            type="submit"
            disabled={saving}
          >
            {saving ? "Creating..." : "Add Test Case"}
          </button>
        </form>
      </section>
      )}

      {!accessDenied && (
      <section style={styles.card}>
        <h2>Existing Test Cases</h2>

        {testCases.length === 0 ? (
          <p>No test cases found for this question.</p>
        ) : (
          testCases.map((testCase, index) => (
            <div key={testCase._id} style={styles.testCase}>
              <div style={styles.testHeader}>
                <h3>
                  Test Case {index + 1}{" "}
                  <small style={styles.orderHint}>(order: {testCase.order ?? index})</small>
                </h3>

                <span
                  style={
                    testCase.visibility === "hidden"
                      ? styles.hiddenBadge
                      : styles.sampleBadge
                  }
                >
                  {testCase.visibility}
                </span>
              </div>

              {editingId === testCase._id ? (
                <form onSubmit={(event) => handleUpdate(event, testCase._id)}>
                  <label style={styles.label}>Input</label>
                  <textarea
                    style={styles.textarea}
                    name="input"
                    value={editForm.input}
                    onChange={handleEditChange}
                  />

                  <label style={styles.label}>Expected Output</label>
                  <textarea
                    style={styles.textarea}
                    name="expectedOutput"
                    value={editForm.expectedOutput}
                    onChange={handleEditChange}
                  />

                  <label style={styles.label}>Visibility</label>
                  <select
                    style={styles.input}
                    name="visibility"
                    value={editForm.visibility}
                    onChange={handleEditChange}
                  >
                    <option value="sample">Sample - visible to students</option>
                    <option value="hidden">Hidden - not visible to students</option>
                  </select>

                  <label style={styles.label}>Order</label>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    name="order"
                    value={editForm.order}
                    onChange={handleEditChange}
                  />

                  <label style={styles.label}>Explanation (optional)</label>
                  <textarea
                    style={styles.textarea}
                    name="explanation"
                    value={editForm.explanation}
                    onChange={handleEditChange}
                  />

                  <div style={styles.actionsRow}>
                    <button
                      style={styles.createButton}
                      type="submit"
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "Save Changes"}
                    </button>
                    <button
                      style={styles.secondaryButton}
                      type="button"
                      onClick={cancelEdit}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p>
                    <strong>Input:</strong>
                  </p>
                  <pre style={styles.pre}>{testCase.input || "(empty)"}</pre>

                  <p>
                    <strong>Expected Output:</strong>
                  </p>
                  <pre style={styles.pre}>
                    {testCase.expectedOutput || "(empty)"}
                  </pre>

                  {testCase.explanation && (
                    <>
                      <p>
                        <strong>Explanation:</strong>
                      </p>
                      <p>{testCase.explanation}</p>
                    </>
                  )}

                  <div style={styles.actionsRow}>
                    <button
                      style={styles.secondaryButton}
                      type="button"
                      onClick={() => startEdit(testCase)}
                      disabled={saving || reordering}
                    >
                      Edit
                    </button>

                    <button
                      style={styles.secondaryButton}
                      type="button"
                      onClick={() => handleToggleVisibility(testCase)}
                      disabled={saving || reordering}
                    >
                      Mark {testCase.visibility === "hidden" ? "Sample" : "Hidden"}
                    </button>

                    <button
                      style={styles.secondaryButton}
                      type="button"
                      onClick={() => handleMove(index, -1)}
                      disabled={index === 0 || reordering || saving}
                    >
                      ↑ Move Up
                    </button>

                    <button
                      style={styles.secondaryButton}
                      type="button"
                      onClick={() => handleMove(index, 1)}
                      disabled={
                        index === testCases.length - 1 || reordering || saving
                      }
                    >
                      ↓ Move Down
                    </button>

                    <button
                      style={styles.deleteButton}
                      type="button"
                      onClick={() => handleDelete(testCase._id)}
                      disabled={saving || reordering}
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </section>
      )}
    </div>
  );
};

const styles = {
  page: {
    padding: "30px",
    maxWidth: "1000px",
    margin: "0 auto",
  },

  backButton: {
    padding: "10px 16px",
    marginBottom: "20px",
    border: "1px solid #ccc",
    borderRadius: "6px",
    background: "#fff",
    cursor: "pointer",
  },

  header: {
    marginBottom: "20px",
  },

  card: {
    background: "#fff",
    padding: "25px",
    marginTop: "20px",
    borderRadius: "10px",
    border: "1px solid #ddd",
  },

  message: {
    padding: "12px",
    marginTop: "15px",
    background: "#e0f2fe",
    borderRadius: "6px",
  },

  label: {
    display: "block",
    fontWeight: "bold",
    marginBottom: "6px",
    marginTop: "15px",
  },

  input: {
    display: "block",
    width: "100%",
    padding: "12px",
    boxSizing: "border-box",
  },

  textarea: {
    display: "block",
    width: "100%",
    minHeight: "90px",
    padding: "12px",
    boxSizing: "border-box",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    lineHeight: 1.5,
    whiteSpace: "pre-wrap",
  },

  createButton: {
    marginTop: "20px",
    padding: "12px 20px",
    background: "#2563eb",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
  },

  testCase: {
    padding: "20px",
    marginTop: "15px",
    border: "1px solid #ddd",
    borderRadius: "8px",
  },

  testHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },

  sampleBadge: {
    padding: "5px 10px",
    background: "#dcfce7",
    borderRadius: "5px",
  },

  hiddenBadge: {
    padding: "5px 10px",
    background: "#fee2e2",
    borderRadius: "5px",
  },

  pre: {
    background: "#f5f5f5",
    padding: "12px",
    borderRadius: "6px",
    whiteSpace: "pre-wrap",
  },

  deleteButton: {
    padding: "8px 14px",
    background: "#dc2626",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
  },

  secondaryButton: {
    padding: "8px 14px",
    background: "#f1f5f9",
    color: "#0f172a",
    border: "1px solid #cbd5e1",
    borderRadius: "6px",
    cursor: "pointer",
  },

  actionsRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    marginTop: "12px",
    alignItems: "center",
  },

  orderHint: {
    fontWeight: "normal",
    color: "#64748b",
    fontSize: "0.85em",
  },
};

export default ManageTestCases;
