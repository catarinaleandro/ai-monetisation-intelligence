import "server-only";
import { actionLabels, type Action } from "./workflow";

const instruction = [
  "You review a drop in monthly active AI users in a synthetic subscription product. Use only the supplied figures and respect the selected filters.",
  "Choose exactly one supplied action. Use task to investigate a business change, or data_issue to check a suspected measurement problem.",
  "Return a JSON object with action (task or data_issue), title (at most 100 characters), and draft (at most 600 characters).",
  "Include the current and previous active-user counts and the percentage drop. For a task, suggest checking which plans or segments within scope account for the drop. For a data issue, distinguish a suspected coverage problem from a confirmed one. Do not infer an unproven cause or propose changing the source figures.",
].join(" ");

export async function proposeAction(evidence: object) {
  const groq = process.env.GROQ_API_KEY?.trim();
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const facts = JSON.stringify({ evidence, allowedActions: actionLabels });
  const options = { method: "POST", signal: AbortSignal.timeout(12000), cache: "no-store" as const };
  let result: string | undefined;

  if (groq) {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      ...options,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + groq },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b", reasoning_effort: "low", max_completion_tokens: 800,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: instruction }, { role: "user", content: facts }],
      }),
    });
    if (!response.ok) throw new Error("Groq proposal request failed");
    result = (await response.json()).choices?.[0]?.message?.content;
  } else if (gemini) {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent", {
      ...options,
      headers: { "Content-Type": "application/json", "x-goog-api-key": gemini },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ parts: [{ text: facts }] }],
        generationConfig: {
          responseMimeType: "application/json", temperature: 0.15, maxOutputTokens: 768,
          thinkingConfig: { thinkingLevel: "MINIMAL" },
          responseSchema: {
            type: "OBJECT", required: ["action", "title", "draft"],
            properties: {
              action: { type: "STRING", enum: Object.keys(actionLabels) },
              title: { type: "STRING" }, draft: { type: "STRING" },
            },
          },
        },
      }),
    });
    if (!response.ok) throw new Error("Gemini proposal request failed");
    const raw = await response.json();
    result = raw.candidates?.[0]?.content?.parts
      ?.filter((p: { thought?: boolean }) => !p.thought)
      .map((p: { text?: string }) => p.text ?? "").join("");
  }

  if (!result) throw new Error("No proposal returned");
  const { action, title, draft } = JSON.parse(result) ?? {};
  if ((action !== "task" && action !== "data_issue") ||
    typeof title !== "string" || !title.trim() || title.trim().length > 100 ||
    typeof draft !== "string" || !draft.trim() || draft.trim().length > 600) {
    throw new Error("Invalid proposal returned");
  }
  return { action: action as Action, title: title.trim(), draft: draft.trim() };
}
