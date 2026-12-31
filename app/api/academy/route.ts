import { clientIp } from "../../../lib/client-ip";
import { requestPages, type RequestKind } from "../../../lib/forms";
import {
  load,
  save,
  createUser,
  login,
  logout,
  identify,
  personal,
  history,
  storeFile,
  firstAdmin,
  own,
  signedUpload,
  limit,
  errorResponse,
  passwordToken,
  readPasswordToken,
  setPassword,
  stopwatch,
} from "../../../lib/server";
import {
  sendMail,
  mailConfigured,
  payslipMail,
  certificateMail,
  receiptMail,
  resetMail,
  welcomeMail,
  placementConfirmation,
  bookingConfirmation,
  academyAlert,
  storeReceipt,
} from "../../../lib/mail";
import { savePage, savedSection } from "../../../lib/site";
import { boardRead, boardWrite } from "../../../lib/board-store";
import { remotePdf } from "../../../lib/embed";
import {
  check,
  Failure,
  record,
  publicRequest,
  placementOwner,
  operate,
  ensureAllowed,
  str,
  historyScope,
  compactView,
  listRows,
  boardRecord,
  boardTeaches,
  adminStats,
  payDraft,
  touchPresence,
  readRegistration,
  finishRegistration,
  type User,
  PAY_CURRENCY,
} from "../../../lib/domain";
import { SECRET_NAMES, PUBLIC_NAMES, canStoreSecrets, fromPage, seal, secret } from "../../../lib/secrets";
import { billSubscriptions } from "../../../lib/accounts";
import { familyOf, isLevelCertificate, mayApprove } from "../../../lib/results";
import { arabic } from "../../../lib/arabic";
import { reports } from "../../../lib/reports";
import { NextRequest, after } from "next/server";
export const dynamic = "force-dynamic";
// The groups of large records the dashboard says it does not need.
const skips = (req: NextRequest) => (req.headers.get("x-skip") || "").split(",");
export async function GET(req: NextRequest) {
  try {
    const clock = stopwatch();
    let snapshot = await load();
    clock.mark("load");
    let u = await identify(snapshot.state);
    clock.mark("identify");
    check(u, "Please sign in", 401);
    // A new month's subscription invoices, saved before anyone sees them. If
    // someone else saved first, theirs are read instead.
    if (billSubscriptions(snapshot.state)) {
      const id = u.id;
      await save(snapshot).catch(() => {});
      snapshot = await load();
      u = snapshot.state.users.find((x) => x.id === id && x.enabled);
      check(u, "Please sign in", 401);
    }
    const { state } = snapshot;
    await personal(snapshot, u);
    clock.mark("personal");
    const body = { ...compactView(state, u, skips(req)), mail: mailConfigured() };
    clock.mark("view");
    // The day this account last opened the platform (once a day; a failed
    // save is only a missed mark).
    if (touchPresence(state, u)) after(() => save(snapshot).catch(() => {}));
    return Response.json(body, {
      headers: {
        "Cache-Control": "private, no-store",
        "Server-Timing": clock.header(),
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(req: NextRequest) {
  try {
    // A website form sent without the page's script (see lib/forms.ts).
    const formPost = (req.headers.get("content-type") || "").startsWith(
      "application/x-www-form-urlencoded",
    );
    const origin = req.headers.get("origin");
    check(
      origin &&
        new URL(origin).host === req.headers.get("host") &&
        (formPost || req.headers.get("x-academy") === "1"),
      "Origin denied",
    );
    const ip = clientIp(req.headers);
    let mime = req.headers.get("content-type") || "";
    check(
      Number(req.headers.get("content-length")) < 4100000,
      "Request too large",
      413,
    );
    const fileMode = mime.startsWith("multipart/form-data");
    check(
      fileMode || formPost || mime.startsWith("application/json"),
      "JSON required",
      415,
    );
    const p: any = fileMode
      ? { action: "file" }
      : formPost
        ? Object.fromEntries(await req.formData())
        : await req.json();
    check(!formPost || p.action === "request");
    const back = (result: "sent" | "error") =>
      new Response(null, {
        status: 303,
        headers: {
          Location:
            (p.lang === "ar" ? "/ar" : "") +
            (requestPages[p.kind as RequestKind] || "/contact") +
            "?" + result + "=1#main",
        },
      });
    if (p.action === "logout") {
      await logout();
      return Response.json({ ok: true });
    }
    if (["login", "request", "forgot", "reset"].includes(p.action))
      await limit(ip + p.action, p.action === "forgot" ? 5 : 25);
    // Links in emails point at the public site address when it is set.
    const site = (
      process.env.ACADEMY_SITE_URL || new URL(req.url).origin
    ).replace(/\/$/, "");
    let snapshot = await load(),
      s = snapshot.state;
    if (p.action === "login") {
      await firstAdmin(snapshot, p);
      return Response.json({ role: await login(s, p) });
    }
    if (p.action === "signup") {
      // Learners and parents make their own account from the website, and a
      // learner can join a free course in the same step.
      await limit("signup:" + ip, 5, 3600000);
      const role = p.role === "parent" ? "parent" : "student";
      await createUser(s, {
        role,
        name: p.name,
        email: p.email,
        password: p.password,
      });
      const fresh = s.users.at(-1)!;
      let joined = "";
      if (role === "student" && p.course) {
        const c = s.rows.find(
          (r) =>
            r.kind === "course" &&
            r.id === p.course &&
            r.status === "Published",
        );
        if (c && !c.amount) {
          operate(s, fresh, { action: "joinCourse", course: c.id });
          joined = c.id;
        }
      }
      await save(snapshot);
      await login(s, { email: fresh.email, password: p.password });
      return Response.json({ role, joined });
    }
    if (p.action === "request") {
      try {
        publicRequest(s, p);
      } catch (e) {
        if (formPost && e instanceof Failure) return back("error");
        throw e;
      }
      await save(snapshot);
      const r = s.rows.find((x) => x.kind === p.kind)!,
        owner = r.kind === "contact" ? undefined : placementOwner(s),
        // The chosen time as the visitor's own clock shows it.
        when = (l: "ar" | "en") =>
          r.start
            ? new Date(r.start).toLocaleString(l === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
                timeZone: r.zone,
                dateStyle: "full",
                timeStyle: "short",
              })
            : undefined,
        // The academy inbox, and the director for placement and booking.
        inboxes = [
          ...new Set(
            [process.env.ADMIN_NOTIFICATION_EMAIL, owner?.email].filter(
              (x): x is string => !!x,
            ),
          ),
        ];
      after(async () => {
        for (const inbox of inboxes)
          await sendMail(
            academyAlert(inbox, r.kind as "placement" | "contact" | "booking", [
              ["Name", r.title],
              ["Email", r.email],
              ["Phone", r.phone],
              ["Learner", r.audience],
              ["Program", r.program],
              ["Requested time", when("en")],
              ["Country", r.country],
              ["Time zone", r.zone],
              ["Preferred time", r.period],
              ["Message", r.body],
            ]),
          );
        if (r.kind === "booking")
          await sendMail(
            bookingConfirmation(
              r.email!,
              r.title,
              r.program!,
              { ar: when("ar")!, en: when("en")!, zone: r.zone! },
              p.lang === "ar" ? "ar" : "en",
            ),
          );
        if (r.kind === "placement")
          await sendMail(
            placementConfirmation(
              r.email!,
              r.title,
              r.program!,
              p.lang === "ar" ? "ar" : "en",
            ),
          );
      });
      return formPost ? back("sent") : Response.json({ ok: true });
    }
    if (p.action === "forgot") {
      // Same answer whether or not the address has an account.
      const email = String(p.email || "")
        .trim()
        .toLowerCase();
      await limit("forgot:" + email, 3);
      const u = s.users.find((x) => x.email === email && x.enabled);
      if (u) {
        const url = site + "/reset?token=" + passwordToken(u, 60);
        after(() => sendMail(resetMail(u.email, u.name, url, 60)));
      }
      return Response.json({ ok: true });
    }
    if (p.action === "reset") {
      const u = readPasswordToken(s, p.token);
      await setPassword(snapshot, u, p.password);
      return Response.json({ ok: true });
    }
    let u = await identify(s);
    check(u, "Sign in again", 401);
    if (p.action === "changePassword") {
      // The current password is checked first. Changing it signs every other
      // device out; this one gets a fresh session with the new password.
      try {
        await login(s, { email: u.email, password: p.current });
      } catch (e) {
        if (e instanceof Failure && e.status === 401)
          throw new Failure("The current password is incorrect", 400);
        throw e;
      }
      check(p.password !== p.current, "Choose a new password", 400);
      await setPassword(snapshot, u, p.password);
      await login(s, { email: u.email, password: p.password });
      return Response.json({ ok: true });
    }
    // The Integrations page: what is set (never the keys themselves), and a
    // check that a key works.
    if (p.action === "integrationStatus") {
      check(u.role === "admin", "Access denied", 403);
      const env = (k: string) => !!process.env[k];
      return Response.json(
        {
          canStore: canStoreSecrets(),
          inUse: Object.fromEntries([...SECRET_NAMES, ...PUBLIC_NAMES].map((k) => [k, fromPage(k) ? "page" : env(k) ? "env" : ""])),
          payments: {
            xpay: !!secret("XPAY_SECRET_KEY") && !!secret("XPAY_WEBHOOK_SECRET"),
            xpayLive: /^sk_live_/.test(secret("XPAY_SECRET_KEY") || ""),
            stripe: /^(sk|rk)_(test|live)_/.test(secret("STRIPE_SECRET_KEY") || "") && /^whsec_/.test(secret("STRIPE_WEBHOOK_SECRET") || ""),
            stripeLive: /^(sk|rk)_live_/.test(secret("STRIPE_SECRET_KEY") || ""),
            paypal: !!secret("PAYPAL_CLIENT_ID") && !!secret("PAYPAL_CLIENT_SECRET"),
            paypalLive: secret("PAYPAL_ENV") === "live",
          },
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    // A level certificate by email, with the PDF the approver's browser drew:
    // to the learner and each parent, apart, so no address is shown to another.
    if (p.action === "certificateSend") {
      const find = (x: typeof s) => x.rows.find((r) => r.id === p.id && isLevelCertificate(r) && r.status === "Issued");
      const c = find(s);
      check(c, "Record not found", 404);
      check(mayApprove(s, u, c.program), "Access denied", 403);
      check(mailConfigured(), "Email is not set up yet", 409);
      check(typeof p.pdf === "string" && p.pdf.length < 4_000_000 && p.pdf.startsWith("JVBERi0") && /^[A-Za-z0-9+/=]+$/.test(p.pdf), "The certificate file is not valid", 400);
      await limit("certificates:" + u.id, 600, 3600000);
      const learner = s.users.find((x) => x.id === c.student)?.name || c.title;
      const people = [c.student!, ...familyOf(s, c.student!)].map((id) => s.users.find((x) => x.id === id && x.enabled)).filter((x) => !!x);
      let sent = 0;
      for (const [i, x] of people.entries()) {
        // The email service takes two messages a second.
        if (i) await new Promise((ok) => setTimeout(ok, 550));
        if (await sendMail(certificateMail(x.email, x.name, learner, { level: [arabic(c.level!), c.level!], program: [arabic(c.program!), c.program!], score: c.score!, number: c.number! }, p.pdf, site + "/lms"))) sent++;
      }
      check(sent, "The email service refused the message", 502);
      for (let attempt = 1; ; attempt++) {
        const row = find(snapshot.state);
        if (!row) break;
        row.sentAt = row.updated = new Date().toISOString();
        try {
          await save(snapshot);
          break;
        } catch (e) {
          if (!(e instanceof Failure) || e.status !== 409 || attempt === 8) throw e;
          await new Promise((ok) => setTimeout(ok, Math.random() * 60 * attempt));
          snapshot = await load();
        }
      }
      return Response.json({ ...compactView(snapshot.state, u, skips(req)), mail: true });
    }
    if (p.action === "testIntegration") {
      check(u.role === "admin", "Access denied", 403);
      const what = String(p.what || "");
      const ok = (detail: string) => Response.json({ ok: true, detail });
      const bad = (detail: string) => Response.json({ ok: false, detail });
      if (what === "email") {
        if (!mailConfigured()) return bad("Email is not set: add the Resend key and the sender address.");
        const sent = await sendMail({
          to: u.email,
          subject: "Test email · UMA Academy",
          text: "This test email confirms that the academy can send emails.",
          html: "<p>This test email confirms that the academy can send emails.</p>",
        }).catch(() => false);
        return sent ? ok("A test email was sent to " + u.email) : bad("The email service refused the message. Check the key and the sender's domain in Resend.");
      }
      const tests: Record<string, () => Promise<Response>> = {
        claude: () => fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": use, "anthropic-version": "2023-06-01" } }),
        gemini: () => fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": use } }),
        openai: () => fetch("https://api.openai.com/v1/models", { headers: { authorization: "Bearer " + use } }),
      };
      const names: Record<string, string> = { claude: "ANTHROPIC_API_KEY", gemini: "GEMINI_API_KEY", openai: "OPENAI_API_KEY" };
      check(Object.hasOwn(tests, what), "Unknown check", 400);
      // A key typed but not saved yet is tried for this one request only;
      // it is neither stored nor logged.
      const typed = typeof p.key === "string" ? p.key.trim() : "";
      check(!typed || (typed.length >= 10 && typed.length <= 400 && !/\s/.test(typed)), "Check the key: paste it without spaces", 400);
      const use = typed || secret(names[what]) || "";
      if (!use) return bad("No key is set.");
      try {
        const r = await tests[what]();
        return r.ok ? ok(typed ? "The key works. Save it to use it." : "The key works.") : bad(r.status === 401 || r.status === 403 ? "The key was refused." : "The service answered " + r.status + ".");
      } catch {
        return bad("The service could not be reached.");
      }
    }
    if (p.action === "reports")
      return Response.json(reports(s, u, { from: p.from, to: p.to }), {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (p.action === "adminStats")
      return Response.json(adminStats(s, u), {
        headers: { "Cache-Control": "private, no-store" },
      });
    // A confirmed payment's receipt (drawn in the administrator's browser)
    // to the learner and their parents.
    if (p.action === "sendReceipt") {
      check(u.role === "admin", "Access denied", 403);
      const r = s.rows.find((x) => x.kind === "payment" && x.id === p.id);
      check(r && r.status === "Confirmed" && r.receipt, "Record not found", 404);
      const pdf = typeof p.pdf === "string" ? p.pdf : "";
      check(pdf.length < 4_000_000 && pdf.startsWith("JVBERi0"), "Invalid file", 400);
      const learner = s.users.find((x) => x.id === r!.student);
      const parents = s.rows
        .filter((g) => g.kind === "guardian" && g.student === r!.student && g.status === "Active")
        .map((g) => s.users.find((x) => x.id === g.ref && x.enabled))
        .filter(Boolean);
      const site = (process.env.ACADEMY_SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
      let sent = false;
      for (const to of [learner, ...parents])
        if (to?.enabled)
          sent =
            (await sendMail(
              receiptMail(to.email, to.name, learner?.name || "", r!, pdf, site + "/lms"),
            )) || sent;
      return Response.json({ ok: true, sent });
    }
    if (p.action === "payDraft")
      return Response.json(payDraft(s, u, str(p.teacher, 64), str(p.month, 7)), {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (p.action === "list")
      return Response.json(listRows(s, u, p), {
        headers: { "Cache-Control": "private, no-store" },
      });
    // Lesson board: the learner's record, and the board's pages, which live
    // in their own table (a teacher's own board, per learner or none).
    if (p.action === "boardRecord")
      return Response.json(boardRecord(s, u, str(p.student, 64)), {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (p.action === "boardLoad" || p.action === "boardSave") {
      check(u.role === "teacher" || u.role === "admin", "Access denied", 403);
      const student = str(p.student, 64);
      check(!student || boardTeaches(s, u, student), "Access denied", 403);
      if (p.action === "boardLoad")
        return Response.json(
          { pages: await boardRead(u.id, student) },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      await limit("board:" + u.id, 240);
      await boardWrite(u.id, student, p.pages);
      return Response.json({ ok: true, at: Date.now() });
    }
    if (p.action === "history")
      return Response.json(
        { rows: await history(historyScope(s, u), p.before) },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    let fileId = "",
      uploadUrl = "",
      uploadType = "";
    // A lesson PDF still read from the original site: copied into storage
    // once (before the retry loop), then the lesson points at the copy.
    let imported: { id: string; size: number; name: string } | undefined;
    if (p.action === "importRemote" && !fileMode) {
      check(u.role === "admin", "Access denied", 403);
      const lesson = s.rows.find((r) => r.kind === "lesson" && r.id === p.id);
      check(lesson && remotePdf(lesson.url), "This lesson has no file on the original site", 409);
      const res = await fetch(lesson!.url!, { signal: AbortSignal.timeout(60000) });
      check(res.ok, "The original site did not send the file", 502);
      const bytes = Buffer.from(await res.arrayBuffer());
      check(bytes.subarray(0, 5).toString() === "%PDF-", "The file is not a PDF", 422);
      check(bytes.length <= 50000000, "Files must be under 50 MB", 400);
      const id = crypto.randomUUID();
      const name = decodeURIComponent(new URL(lesson!.url!).pathname.split("/").pop() || "lesson.pdf");
      if (own || bytes.length < 4000000) await storeFile(id, bytes, "application/pdf");
      else {
        const put = await fetch(await signedUpload(id), {
          method: "PUT",
          headers: { "content-type": "application/pdf", "x-upsert": "false" },
          body: bytes,
        });
        check(put.ok, "Storage did not take the file", 502);
      }
      imported = { id, size: bytes.length, name };
    }
    // New secret keys are sealed here, once, before anything is saved; the
    // record never holds a key in the clear.
    if (p.action === "saveIntegrations" && !fileMode) {
      check(u.role === "admin", "Access denied", 403);
      const sealed: Record<string, { blob: string; hint: string } | null> = {};
      for (const [k, v] of Object.entries((p.secrets || {}) as Record<string, unknown>)) {
        check((SECRET_NAMES as readonly string[]).includes(k), "Unknown key", 400);
        if (v === null) {
          sealed[k] = null;
          continue;
        }
        const key = String(v ?? "").trim();
        if (!key) continue;
        check(key.length >= 10 && key.length <= 400 && !/\s/.test(key), "Check the key: paste it without spaces", 400);
        check(k !== "XPAY_SECRET_KEY" || /^sk_(test|live)_/.test(key), "The XPay secret key starts with sk_test_ or sk_live_", 400);
        check(k !== "STRIPE_SECRET_KEY" || /^(sk|rk)_(test|live)_/.test(key), "The Stripe secret key starts with sk_test_ or sk_live_", 400);
        check(k !== "STRIPE_WEBHOOK_SECRET" || /^whsec_/.test(key), "The Stripe webhook secret starts with whsec_", 400);
        check(canStoreSecrets(), "The server has no encryption key for saving keys", 503);
        sealed[k] = { blob: seal(key), hint: key.slice(-4) };
      }
      p.sealed = sealed;
      delete p.secrets;
    }
    const mails: (() => Promise<unknown>)[] = [];
    // An upload's form is read once, and its file stored once, so a save that
    // meets someone else's change can be tried again without the file.
    const upload = fileMode ? await req.formData() : null;
    let storedId = "";
    // Sign-in accounts made in an earlier attempt, so a retry uses them again.
    const made = new Map<string, string>();
    // Every save checks one global revision, so two people saving at the same
    // moment make the later save fail. Changes that are safe to repeat are
    // applied again to fresh data, up to eight times, before the error is
    // shown. New accounts have outside effects and are not repeated; an
    // upload is repeated with the file it already stored.
    for (let attempt = 1; ; attempt++) {
      await personal(snapshot, u);
      try {
        if (fileMode) {
          check(u.role !== "student");
          ensureAllowed(s, u, "resource");
          const form = upload!;
          let f = form.get("file");
          const level = form.get("level");
          check(
            f instanceof File && f.size > 0 && f.size < 4000000,
            "Files must be under 4 MB",
            400,
          );
          const bytes = Buffer.from(await f.arrayBuffer()),
            magic = bytes.subarray(0, 12).toString("hex");
          // An HTML lesson: UTF-8 text that starts with markup. It is only ever
          // served sandboxed, as its own opaque origin.
          const head = bytes
            .subarray(0, 2048)
            .toString("utf8")
            .replace(/^\uFEFF/, "");
          const html =
            f.type === "text/html" &&
            /\.html?$/i.test(f.name) &&
            /^\s*</.test(head) &&
            !bytes.includes(0);
          // Audio for listening questions and audio lessons.
          const audio = f.type.startsWith("audio/")
            ? magic.startsWith("494433") || /^fff[2-9a-f]/.test(magic)
              ? "audio/mpeg"
              : magic.startsWith("52494646") && magic.endsWith("57415645")
                ? "audio/wav"
                : magic.slice(8, 16) === "66747970"
                  ? "audio/mp4"
                  : null
            : null;
          // Office documents for File storage: a ZIP package with the
          // matching extension.
          const office = magic.startsWith("504b0304")
            ? (
                {
                  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                } as Record<string, string>
              )[(/\.([a-z]+)$/i.exec(f.name)?.[1] || "").toLowerCase()] || null
            : null;
          const allowed = html
            ? "text/html"
            : office
              ? office
              : audio
              ? audio
              : magic.startsWith("255044462d")
                ? "application/pdf"
                : magic.startsWith("89504e470d0a1a0a")
                  ? "image/png"
                  : magic.startsWith("ffd8ff")
                    ? "image/jpeg"
                    : magic.startsWith("52494646") && magic.endsWith("57454250")
                      ? "image/webp"
                      : null;
          check(
            allowed && (f.type === allowed || !!audio || !!office),
            "Choose a PDF, PNG, JPEG, WebP, HTML, audio, Word, Excel or PowerPoint file",
            400,
          );
          let r = record("file", str(f.name, 250, true), "Private", u.id, {
            mode: allowed,
            size: f.size,
            level:
              typeof level === "string" && level.trim()
                ? str(level, 90)
                : undefined,
          });
          if (storedId) r = { ...r, id: storedId };
          else {
            await storeFile(r.id, bytes, allowed);
            storedId = r.id;
          }
          fileId = r.id;
          s.rows.unshift(r);
        } else if (imported) {
          const lesson = s.rows.find((r) => r.kind === "lesson" && r.id === p.id);
          check(lesson && remotePdf(lesson.url), "This lesson changed. Reload and try again.", 409);
          const r = {
            ...record("file", str(lesson!.title + " · " + imported.name, 250, true), "Private", u.id, {
              mode: "application/pdf",
              size: imported.size,
              direct: imported.size >= 4000000 ? true : undefined,
            }),
            id: imported.id,
          };
          s.rows.unshift(r);
          lesson!.file = r.id;
          lesson!.url = "";
          lesson!.updated = new Date().toISOString();
          fileId = r.id;
        } else if (p.action === "bigUpload") {
          // The administration's large files: the record first, then a
          // one-time link the browser uploads to directly.
          check(u.role === "admin");
          const name = str(p.name, 250, true);
          const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || "").toLowerCase();
          const mime = (
            {
              pdf: "application/pdf",
              png: "image/png",
              jpg: "image/jpeg",
              jpeg: "image/jpeg",
              webp: "image/webp",
              mp3: "audio/mpeg",
              wav: "audio/wav",
              m4a: "audio/mp4",
              mp4: "video/mp4",
              docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            } as Record<string, string>
          )[ext];
          check(
            mime,
            "Choose a PDF, picture, audio, MP4 video, Word, Excel or PowerPoint file",
            400,
          );
          const size = Number(p.size);
          check(
            Number.isSafeInteger(size) && size > 0 && size <= 50000000,
            "Files must be under 50 MB",
            400,
          );
          const r = record("file", name, "Private", u.id, {
            mode: mime,
            size,
            direct: true,
            level:
              typeof p.level === "string" && p.level.trim()
                ? str(p.level, 90)
                : undefined,
          });
          uploadUrl = await signedUpload(r.id);
          uploadType = mime;
          fileId = r.id;
          s.rows.unshift(r);
        } else if (p.action === "registerStudent") {
          const form = readRegistration(s, u, p);
          const welcome = (x: User) => {
            const link = site + "/reset?token=" + passwordToken(x, 7 * 24 * 60);
            mails.push(() => sendMail(welcomeMail(x.email, x.name, link, 7)));
          };
          await createUser(s, { ...form.student, role: "student" }, made);
          const learner = s.users.at(-1)!;
          welcome(learner);
          let guardian = form.parent?.id;
          if (form.parent && !guardian) {
            await createUser(s, { ...form.parent, role: "parent" }, made);
            const x = s.users.at(-1)!;
            guardian = x.id;
            welcome(x);
          }
          finishRegistration(s, u, form, { student: learner.id, parent: guardian });
        } else if (p.action === "account") {
          check(u.role === "admin");
          // Check the course first, so a refused link never leaves an unused account.
          const course = p.course
            ? s.rows.find(
                (r) =>
                  r.kind === "course" &&
                  r.id === p.course &&
                  r.status === "Published",
              )
            : undefined;
          check(
            !p.course || (course && ["student", "teacher"].includes(p.role)),
            "Choose a published course for a student or teacher",
            400,
          );
          await createUser(s, p, made);
          const created = s.users.at(-1)!;
          const welcome =
            site + "/reset?token=" + passwordToken(created, 7 * 24 * 60);
          mails.push(() =>
            sendMail(welcomeMail(created.email, created.name, welcome, 7)),
          );
          if (course)
            operate(
              s,
              u,
              p.role === "student"
                ? {
                    action: "create",
                    kind: "enrollment",
                    course: course.id,
                    student: created.id,
                  }
                : {
                    action: "assignTeacher",
                    course: course.id,
                    teacher: created.id,
                  },
            );
        } else if (["draft", "publication", "remove"].includes(p.action))
          savePage(s, u, p);
        else if (["saveSection", "deleteSection"].includes(p.action))
          savedSection(s, u, p);
        else {
          const before =
            p.action === "status"
              ? s.rows.find((r) => r.id === p.id && r.kind === "order")?.status
              : undefined;
          operate(s, u, p);
          // An approved pay statement goes to the teacher with its PDF,
          // drawn in the administrator's browser (Arabic text included).
          if (p.action === "payApprove") {
            const slip = s.rows.find((r) => r.id === p.id && r.kind === "payslip");
            const t = slip && s.users.find((x) => x.id === slip.teacher);
            const pdf = typeof p.pdf === "string" ? p.pdf : "";
            if (
              slip &&
              t &&
              pdf.length < 4_000_000 &&
              pdf.startsWith("JVBERi0") // "%PDF-"
            )
              mails.push(() =>
                sendMail(
                  payslipMail(
                    t.email,
                    t.name,
                    slip.month!,
                    slip.hours || 0,
                    slip.amount || 0,
                    PAY_CURRENCY,
                    pdf,
                    site + "/lms",
                  ),
                ),
              );
          }
          // An order approved by hand gets the same receipt as a paid one.
          const order = s.rows.find((r) => r.id === p.id && r.kind === "order");
          const buyer = order && s.users.find((x) => x.id === order.student);
          if (
            order &&
            buyer &&
            before !== "Approved" &&
            order.status === "Approved"
          )
            mails.push(() =>
              sendMail(
                storeReceipt(
                  buyer.email,
                  buyer.name,
                  {
                    id: order.id,
                    titles: (order.items || [order.ref!]).map(
                      (id) => s.rows.find((r) => r.id === id)?.title || "",
                    ),
                    amount: order.amount || 0,
                    currency: order.currency || "USD",
                    discount: order.discount,
                    via: "Manual approval",
                  },
                  site + "/lms",
                ),
              ),
            );
        }
        s.rows.unshift(
          record("audit", str(p.action, 25, true), "Recorded", u.id, {
            body: str(p.role || p.kind || p.page?.slug || p.id, 80),
          }),
        );
        await save(snapshot);
        break;
      } catch (e) {
        const conflict =
          e instanceof Failure &&
          e.status === 409 &&
          e.message.startsWith("Concurrent change");
        if (!conflict || attempt === 8 || p.action === "bigUpload")
          throw e;
        mails.length = 0;
        // A random, growing pause, so retries do not collide again.
        await new Promise((ok) => setTimeout(ok, Math.random() * 60 * attempt));
        snapshot = await load();
        s = snapshot.state;
        u = await identify(s);
        check(u, "Sign in again", 401);
      }
    }
    for (const send of mails) after(send);
    // The board needs only the learner's record back, not the whole view.
    if (["recite", "unrecite", "recitePlace"].includes(p.action))
      return Response.json(boardRecord(s, u, str(p.student, 64)));
    return Response.json({
      ...compactView(s, u, skips(req)),
      mail: mailConfigured(),
      fileId,
      uploadUrl,
      uploadType,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
