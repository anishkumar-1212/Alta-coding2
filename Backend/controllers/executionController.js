const {
  executeCode,
  isLanguageSupported,
  languageMap,
} = require("../services/executionService");

const runCode = async (req, res) => {
  try {
    const { language, code, input } = req.body;

    if (!language || typeof code !== "string" || code.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Language and code are required",
      });
    }

    if (Buffer.byteLength(code, "utf8") > 128 * 1024) {
      return res.status(413).json({ success: false, message: "Source code must be 128 KB or smaller" });
    }
    if (input !== undefined && typeof input !== "string") {
      return res.status(400).json({ success: false, message: "Input must be a string of stdin text" });
    }
    if (typeof input === "string" && Buffer.byteLength(input, "utf8") > 512 * 1024) {
      return res.status(413).json({ success: false, message: "Input must be 512 KB or smaller" });
    }

    if (!isLanguageSupported(language)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported language: ${language}`,
        supportedLanguages: Object.keys(languageMap),
      });
    }

    const result = await executeCode({ language, code, input });

    res.status(200).json({
      success: true,
      result,
    });
  } catch (error) {
    console.error("Run code error:", error.message);
    const unavailable = ["JUDGE0_CONFIG_MISSING", "JUDGE0_NETWORK_ERROR", "JUDGE0_REQUEST_FAILED"].includes(error.code);
    res.status(unavailable ? 503 : 500).json({
      success: false,
      message: unavailable ? "Code execution service is temporarily unavailable" : "Code execution failed",
    });
  }
};

module.exports = { runCode };
