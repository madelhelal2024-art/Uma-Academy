import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// scrypt with 32 MB and three passes (OWASP's advice for this memory size).
// The settings are kept in the hash, so they can be raised later.
const N = 32768, r = 8, p = 3;
const derive = (password: string, salt: Buffer, o: ScryptOptions) =>
  new Promise<Buffer>((ok, no) =>
    scrypt(password.normalize("NFKC"), salt, 32, { ...o, maxmem: 96 * 1024 * 1024 }, (e, key) => (e ? no(e) : ok(key))),
  );
// One at a time: many sign-ins together must not use up a small server's memory.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const done = queue.then(work);
  queue = done.catch(() => {});
  return done;
};

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await inTurn(() => derive(password, salt, { N, r, p }));
  return ["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join("$");
}
const nobody = ["scrypt", N, r, p, randomBytes(16).toString("base64url"), randomBytes(32).toString("base64url")].join("$");
// Without a hash the same work is done, so the time taken does not tell
// whether an address has an account.
export async function verifyPassword(password: string, stored?: string) {
  const [, n, rr, pp, salt, key] = (stored || nobody).split("$");
  const want = Buffer.from(key, "base64url");
  const got = await inTurn(() => derive(password, Buffer.from(salt, "base64url"), { N: +n, r: +rr, p: +pp }));
  return want.length === got.length && timingSafeEqual(want, got) && !!stored;
}
