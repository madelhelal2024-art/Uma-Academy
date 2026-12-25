import { createHmac } from "node:crypto";
import type { Row } from "./schema.ts";
export type ProviderId = "paymob" | "kashier" | "stripe" | "paypal" | "sandbox";
export interface Provider {
  readonly id: ProviderId;
  simulate(
    plan: string,
    cycle: string,
  ): {
    provider: ProviderId;
    plan: string;
    cycle: string;
    status: string;
    amount: number;
  };
}
export const sandbox: Provider = {
  id: "sandbox",
  simulate(plan, cycle) {
    return { provider: this.id, plan, cycle, status: "Simulated", amount: 0 };
  },
};
export function learningEvent(row: Row, origin: string) {
  return {
    id: row.id,
    actor: { account: { homePage: origin, name: row.owner } },
    verb: { id: "http://adlnet.gov/expapi/verbs/completed" },
    object: { id: origin + "/?game=" + row.game },
    timestamp: new Date(row.created).toISOString(),
    result: {
      completion: true,
      score: { raw: row.points, max: row.max, min: 0 },
    },
    ...(row.context
      ? { context: { extensions: { [origin + "/lesson"]: row.context } } }
      : {}),
  };
}
// Send only from a trusted server with a single explicitly configured institutional scope.
export async function notify(
  rows: Row[],
  env: Record<string, string | undefined>,
  send: typeof fetch = fetch,
) {
  const {
    GS_HOOK_URL: url,
    GS_HOOK_SECRET: key,
    GS_HOOK_ORG: tenant,
    GS_ORIGIN: origin,
  } = env;
  if (
    !url ||
    !key ||
    key.length < 32 ||
    !tenant ||
    !origin ||
    !url.startsWith("https://") ||
    !origin.startsWith("https://")
  )
    return [];
  const results = [];
  for (const row of rows.filter(
    (x) => x.kind === "attempts" && x.org === tenant,
  )) {
    const body = JSON.stringify(learningEvent(row, origin)),
      time = String(Date.now());
    const mac = createHmac("sha256", key)
      .update(time + "." + body)
      .digest("hex");
    try {
      const res = await send(url, {
        method: "POST",
        redirect: "error",
        body,
        headers: {
          "content-type": "application/json",
          "x-games-time": time,
          "x-games-signature": mac,
          "idempotency-key": row.id,
        },
        signal: AbortSignal.timeout(2500),
      });
      results.push(res.ok);
    } catch {
      results.push(false);
    }
  }
  return results;
}
