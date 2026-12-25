import { createPrivateKey, sign } from "node:crypto";
export async function bridge(op: string, value: unknown = {}) {
  const at = Date.now().toString(),
    body = JSON.stringify({ op, value });
  const key = createPrivateKey({
    key: Buffer.from(process.env.GS_SIGN!, "base64"),
    format: "der",
    type: "pkcs8",
  });
  const res = await fetch(process.env.GS_URL + "/functions/v1/games-private", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      "gs-time": at,
      "gs-signature": sign(
        null,
        Buffer.from("games-v1:" + at + ":" + body),
        key,
      ).toString("base64"),
    },
    body,
    signal: AbortSignal.timeout(18000),
  });
  if (!res.ok) throw Error("Store " + op + " " + res.status);
  return op === "file" ? res.blob() : res.json();
}
