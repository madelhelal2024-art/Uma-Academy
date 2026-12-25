// Every unexpected server error leaves one line in the log: what kind, where
// in the code and on which page. Its message is left out, since it may quote
// a person's details, and visitors never see any of it.
export function onRequestError(error: unknown, request: { path: string; method: string }, context: { routePath: string; routeType: string }) {
  const e = error as { name?: string; digest?: string; stack?: string };
  console.error(
    "[server-error]",
    JSON.stringify({
      name: e?.name || "Error",
      digest: e?.digest,
      at: e?.stack?.split("\n").find((l) => /^\s+at /.test(l))?.trim().slice(0, 200),
      method: request.method,
      page: request.path.replace(/[?#].*$/, "").slice(0, 200),
      route: context.routePath,
      type: context.routeType,
    }),
  );
}
