import { createPrivateKey, sign } from "node:crypto";
export async function gateway(action, payload = {}) {
  const key = createPrivateKey({
    key: Buffer.from(process.env.ACADEMY_SIGNING_KEY, "base64"),
    type: "pkcs8",
    format: "der",
  });
  const at = String(Date.now()),
    body = JSON.stringify({ action, payload });
  const signature = sign(
    null,
    Buffer.from("academy-server\n" + at + "\n" + body),
    key,
  ).toString("base64");
  const res = await fetch(
    process.env.SUPABASE_URL + "/functions/v1/academy-server",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-academy-time": at,
        "x-academy-signature": signature,
      },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok)
    throw Error("Database gateway " + action + " · HTTP " + res.status);
  return action === "download" ? res.blob() : res.json();
}
