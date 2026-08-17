import express from "express";
import triageRouter from "./routes/triage.js";

const app = express();
app.use(express.json());

// Mount triage route
app.use(triageRouter);

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Stub mode: ${process.env.LLM_STUB === "1" ? "ENABLED" : "DISABLED"}`);
    console.log(`LLM status: ${process.env.LLM_ENABLED === "false" ? "DISABLED (Kill Switch)" : "ENABLED"}`);
  });
}

export default app;
