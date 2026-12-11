const JUDGE0_API_URL = process.env.JUDGE0_API_URL?.replace(/\/+$/, "");
const JUDGE0_API_KEY = process.env.JUDGE0_API_KEY;
const JUDGE0_API_HOST = process.env.JUDGE0_API_HOST;


// language name -> Judge0 language_id
const languageMap = {
  javascript: 63,
  python: 71,
  java: 62,
  cpp: 54,
  c: 50,
};

const isLanguageSupported = (language) =>
  Object.prototype.hasOwnProperty.call(languageMap, language);

const decode = (value) =>
  value ? Buffer.from(value, "base64").toString("utf-8") : "";

const executeCode = async ({ language, code, input = "" }) => {
  const languageId = languageMap[language];
  if (!JUDGE0_API_URL || !JUDGE0_API_KEY || !JUDGE0_API_HOST) {
    const error = new Error("Judge0 environment variables are missing");
    error.code = "JUDGE0_CONFIG_MISSING";
    throw error;
  }
  if (!languageId) throw new Error(`Unsupported language: ${language}`);
  const payload = {
    language_id: languageId,
    // Judge0 consumes code and stdin as UTF-8 text; Base64 protects multiline and Unicode input in JSON.
    source_code: Buffer.from(code).toString("base64"),
    stdin: Buffer.from(input).toString("base64"),
  };

  const url = `${JUDGE0_API_URL}/submissions?base64_encoded=true&wait=true&fields=*`;

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-RapidAPI-Key": JUDGE0_API_KEY,
        "X-RapidAPI-Host": JUDGE0_API_HOST,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
  } catch (cause) {
    const error = new Error(cause.name === "TimeoutError" ? "Judge0 request timed out" : "Judge0 network request failed");
    error.code = "JUDGE0_NETWORK_ERROR";
    error.cause = cause;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(`Judge0 request failed with status ${response.status}`);
    error.code = "JUDGE0_REQUEST_FAILED";
    throw error;
  }

  const result = await response.json();

  return {
    statusId: result.status?.id,
    statusDescription: result.status?.description,
    stdout: decode(result.stdout),
    stderr: decode(result.stderr),
    compileOutput: decode(result.compile_output),
    time: result.time,
    memory: result.memory,
  };
};

module.exports = { executeCode, isLanguageSupported, languageMap };
