import { env } from "../config/env.js";
async function postJson(url, headers, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`LLM HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}
// Google Gemini REST API. Model names change often: check Google AI Studio for
// the current free model and set GEMINI_MODEL in .env.
async function askGemini({ system, user }) {
  if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`;
  const data = await postJson(
    url,
    { "x-goog-api-key": env.GEMINI_API_KEY },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    },
  );
  return (
    data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? ""
  );
}

// Groq (OpenAI-compatible endpoint). Pick a current model in the Groq console.
async function askGroq({ system, user }) {
  if (!env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set");
  const data = await postJson(
    "https://api.groq.com/openai/v1/chat/completions",
    { authorization: `Bearer ${env.GROQ_API_KEY}` },
    {
      model: env.GROQ_MODEL,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    },
  );
  return data.choices?.[0]?.message?.content ?? "";
}
export const modelName = () =>
  env.LLM_PROVIDER === "gemini"
    ? env.GEMINI_MODEL
    : env.LLM_PROVIDER === "groq"
      ? env.GROQ_MODEL
      : "rules-v1";
// One function for the rest of the app. Swapping provider = changing one env variable.
export async function askLLM({ system, user, snapshot }) {
  switch (env.LLM_PROVIDER) {
    case "gemini":
      return askGemini({ system, user });
    case "groq":
      return askGroq({ system, user });
    default:
      return mockLlmAnswer(snapshot);
  }
}
