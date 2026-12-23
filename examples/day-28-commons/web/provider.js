import { designBrief } from "./brief.js";

// Fixed endpoints only. The key belongs in an HTTP header, never in model input.
export async function generatePlan(state, provider, key, description, signal) {
  const claude = provider === "anthropic";
  if (!claude && provider !== "openai") throw Error("Choose a provider.");
  if (!description.trim() || description.length > 600)
    throw Error("Describe your idea in 600 characters or fewer.");
  if (
    !/^sk-[A-Za-z0-9_-]{12,500}$/.test(key) ||
    key.startsWith("sk-ant-") !== claude
  )
    throw Error("Check that your key matches the selected provider.");
  if (description.includes(key))
    throw Error("Keep your API key out of the description.");
  const prompt = designBrief(state, description.trim());
  const url = claude
    ? "https://api.anthropic.com/v1/messages"
    : "https://api.openai.com/v1/responses";
  const auth = claude
    ? {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      }
    : { Authorization: "Bearer " + key };
  const body = claude
    ? {
        model: "claude-haiku-4-5",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 1200,
      }
    : {
        model: "gpt-4.1-mini",
        input: prompt,
        store: false,
        max_output_tokens: 1200,
      };
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(body),
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal,
    });
  } catch {
    throw Error(
      signal.aborted
        ? "The request stopped. Check your provider before retrying."
        : "Could not reach the provider. Try Copy & paste instead.",
    );
  }
  if (response.status === 401 || response.status === 403)
    throw Error(
      "The provider refused access. Check the key and model permissions.",
    );
  if (response.status === 429)
    throw Error(
      "The provider reported a usage limit. Check your quota or use Copy & paste.",
    );
  if (!response.ok)
    throw Error("The provider could not create a plan. Try Copy & paste.");
  try {
    const data = await response.json();
    const parts = claude
      ? data.content
      : data.output.flatMap((item) => item.content ?? []);
    const text = parts
      .filter((p) => p.type === (claude ? "text" : "output_text"))
      .map((p) => p.text)
      .join("\n");
    if (!text || text.includes(key)) throw Error();
    return text;
  } catch {
    throw Error("No usable plan came back. Try Copy & paste.");
  }
}
