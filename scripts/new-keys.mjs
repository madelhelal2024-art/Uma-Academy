// Prints this academy's own keys, once. Nothing is written to disk.
import { generateKeyPairSync, randomBytes } from "node:crypto";
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const b64 = (k, type) => k.export({ type, format: "der" }).toString("base64");
console.log("Edge Function, in `trusted`:   '" + b64(publicKey, "spki") + "',");
console.log("Vercel ACADEMY_SIGNING_KEY:    " + b64(privateKey, "pkcs8"));
console.log("Vercel ACADEMY_SESSION_SECRET: " + randomBytes(48).toString("hex"));
console.log("Vercel INTEGRATIONS_KEY:       " + randomBytes(32).toString("hex"));
