"use client";
// The community feed: learners, teachers and administrators share posts,
// like them and comment. Pinned posts come first; administrators can pin
// and remove anything, everyone their own.
import { useEffect, useMemo, useState } from "react";
import { Heart, MessageCircle, Pin, Trash2, ImagePlus, Send, Users } from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import { VideoView } from "./Announcements";
import RichText, { RichView, textOf } from "./RichText";
import { embedUrl } from "../lib/embed";
import type { Row } from "../lib/domain";
import { programs } from "../lib/domain";
import { BookOpen, BookMarked, Moon, Landmark, ArrowRight, Layers } from "lucide-react";

type Person = { id: string; name: string; role: string };
type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: (p: any) => Promise<boolean> };
const ago = (v: string) => {
  const m = Math.round((Date.now() - Date.parse(v)) / 60000);
  if (m < 1) return tx("just now");
  if (m < 60) return m + " " + tx("min");
  if (m < 1440) return Math.round(m / 60) + " " + tx("h");
  return new Date(v).toLocaleDateString([], { dateStyle: "medium" });
};
const initials = (n: string) => n.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("");

export default function Feed({ rows, users, me, busy, send }: Props) {
  const admin = me.role === "admin";
  const staff = admin || me.role === "teacher";
  const all = useMemo(() => rows.filter((r) => r.kind === "feedpost"), [rows]);
  // The community chosen (one per program; "General" holds posts made
  // before the communities existed), kept on this device.
  const [space, setSpace] = useState("");
  const [level, setLevel] = useState("");
  useEffect(() => {
    try {
      const v = localStorage.getItem("ala-community") || "";
      if ([...programs, "General"].includes(v)) setSpace(v);
    } catch {}
  }, []);
  const enter = (v: string) => {
    setSpace(v);
    setLevel("");
    try {
      localStorage.setItem("ala-community", v);
    } catch {}
  };
  const spaceOf = (r: Row) => (r.program && programs.includes(r.program) ? r.program : "General");
  const spaces = [...programs, ...(all.some((r) => spaceOf(r) === "General") ? ["General"] : [])];
  const levels = [...new Set(all.filter((r) => spaceOf(r) === space && r.level).map((r) => r.level!))].sort();
  const posts = useMemo(
    () =>
      all
        .filter((r) => spaceOf(r) === space && (!level.trim() || (r.level || "").toLowerCase().includes(level.trim().toLowerCase())))
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.created.localeCompare(a.created)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, space, level],
  );
  const person = (id?: string) => users.find((x) => x.id === id);
  const [text, setText] = useState("");
  const [postLevel, setPostLevel] = useState("");
  const [video, setVideo] = useState("");
  const [file, setFile] = useState("");
  const [upload, setUpload] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [comment, setComment] = useState<Record<string, string>>({});
  const post = async () => {
    if (await send({ action: "feedPost", body: text, video, file: file || undefined, program: space === "General" ? programs[0] : space, level: postLevel || level })) {
      setPostLevel("");
      setText("");
      setVideo("");
      setFile("");
    }
  };
  const roleLabel = (r?: string) => (r === "admin" ? tx("Administration") : r === "teacher" ? tx("Teacher") : tx("Learner"));
  const icons: Record<string, any> = { "Arabic Language": BookOpen, "Arabic & Qur’an": BookMarked, "Holy Qur’an": Moon, "English Language": Landmark, General: Layers };
  // First, the communities to choose from.
  if (!space)
    return (
      <section className="feed">
        <div className="panel feed-spaces-head">
          <h2>{tx("Academy community")}</h2>
          <p className="muted">{tx("Choose the community you want to enter. Each has its own posts; write your level on a post so classmates find it.")}</p>
        </div>
        <div className="feed-spaces">
          {spaces.map((v) => {
            const Icon = icons[v] || Users;
            const mine = all.filter((r) => spaceOf(r) === v);
            const last = mine.map((r) => r.created).sort().pop();
            return (
              <button type="button" key={v} className="feed-space" onClick={() => enter(v)}>
                <i>
                  <Icon />
                </i>
                <b>{tx(v)}</b>
                <small>
                  {mine.length} {tx("posts")}
                  {last ? " · " + tx("last") + " " + ago(last) : ""}
                </small>
              </button>
            );
          })}
        </div>
      </section>
    );
  return (
    <section className="feed">
      <div className="panel feed-bar">
        <button type="button" onClick={() => enter("")}>
          <ArrowRight className="flip-ltr" /> {tx("All communities")}
        </button>
        <h2>{tx(space)}</h2>
        <label className="row feed-level">
          {tx("Level")}
          <input list="feed-levels" value={level} placeholder={tx("All levels")} onChange={(e) => setLevel(e.target.value)} />
          <datalist id="feed-levels">
            {levels.map((v) => (
              <option key={v} value={v} label={v} />
            ))}
          </datalist>
        </label>
      </div>
      {/* "General" keeps earlier posts; new ones go to a program's community. */}
      <form
        hidden={space === "General"}
        className="panel feed-new"
        onSubmit={(e) => {
          e.preventDefault();
          post();
        }}
      >
        <span className="feed-avatar">{initials(me.name)}</span>
        <div>
          <RichText value={text} onChange={(v) => setText(v)} rows={4} max={3000} start="h2" label={tx("Write a post")} placeholder={tx("Share something with the community…")} />
          <input className="feed-post-level" list="feed-levels" maxLength={60} value={postLevel || level} placeholder={tx("Your level (e.g. Level 1)")} aria-label={tx("Your level")} onChange={(e) => setPostLevel(e.target.value)} />
          {file && (
            <div className="feed-attached">
              <img src={"/api/files/" + file} alt="" />
              <button type="button" className="icon" aria-label={tx("Remove")} onClick={() => setFile("")}>
                ×
              </button>
            </div>
          )}
          <div className="feed-tools">
            {staff && (
              <label className="btn secondary small">
                <ImagePlus /> {upload || tx("Picture")}
                <input
                  type="file"
                  hidden
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    setUpload(tx("Uploading…"));
                    try {
                      const form = new FormData();
                      form.append("file", f);
                      form.append("level", "Community");
                      setFile((await api(form)).fileId);
                    } catch (x: any) {
                      alert(tx(x.message));
                    } finally {
                      setUpload("");
                    }
                  }}
                />
              </label>
            )}
            <input
              dir="ltr"
              className="feed-video"
              aria-label={tx("Video link (optional)")}
              placeholder={tx("YouTube or Vimeo link (optional)")}
              value={video}
              onChange={(e) => setVideo(e.target.value.trim())}
            />
            <button className="btn" disabled={busy || (!textOf(text).trim() && !file && !video) || (!!video && !embedUrl(video))}>
              <Send /> {tx("Post")}
            </button>
          </div>
        </div>
      </form>

      {!posts.length ? (
        <div className="panel empty">
          <Users />
          <p>{tx("No posts yet. Start the conversation.")}</p>
        </div>
      ) : (
        posts.map((r) => {
          const by = person(r.author);
          const liked = (r.likes || []).includes(me.id);
          const replies = r.replies || [];
          return (
            <article key={r.id} className={"panel feed-post" + (r.pinned ? " pinned" : "")}>
              <header>
                <span className="feed-avatar">{initials(by?.name || "?")}</span>
                <div>
                  <b>{by?.name || tx("Member")}</b>
                  <small>
                    {roleLabel(by?.role)} · {ago(r.created)}
                    {r.level ? <span className="feed-tag">{r.level}</span> : null}
                    {r.pinned ? " · " + tx("Pinned") : ""}
                  </small>
                </div>
                <span className="feed-actions">
                  {admin && (
                    <button type="button" className={"icon" + (r.pinned ? " on" : "")} title={r.pinned ? tx("Unpin") : tx("Pin to the top")} aria-label={r.pinned ? tx("Unpin") : tx("Pin to the top")} onClick={() => send({ action: "feedPin", id: r.id })}>
                      <Pin />
                    </button>
                  )}
                  {(admin || r.author === me.id) && (
                    <button type="button" className="icon" title={tx("Delete")} aria-label={tx("Delete")} onClick={() => confirm(tx("Delete this post?")) && send({ action: "feedRemove", id: r.id })}>
                      <Trash2 />
                    </button>
                  )}
                </span>
              </header>
              {r.body && (r.mode === "rich" ? <div className="feed-text"><RichView html={r.body} /></div> : <p className="feed-text" dir="auto">{r.body}</p>)}
              {r.file && <img className="feed-img" src={"/api/files/" + r.file} alt="" loading="lazy" />}
              <VideoView src={r.video} />
              <footer>
                <button type="button" className={"feed-like" + (liked ? " on" : "")} aria-pressed={liked} onClick={() => send({ action: "feedLike", id: r.id })}>
                  <Heart /> {(r.likes || []).length || ""} {tx("Like")}
                </button>
                <button type="button" className="feed-like" aria-expanded={!!open[r.id]} onClick={() => setOpen({ ...open, [r.id]: !open[r.id] })}>
                  <MessageCircle /> {replies.length || ""} {tx("Comments")}
                </button>
              </footer>
              {open[r.id] && (
                <div className="feed-comments">
                  {replies.map((c) => (
                    <div key={c.id} className="feed-comment">
                      <span className="feed-avatar small">{initials(person(c.author)?.name || "?")}</span>
                      <div>
                        <b>{person(c.author)?.name || tx("Member")}</b> <small>{ago(c.at)}</small>
                        {c.rich ? <RichView html={c.body} /> : <p dir="auto">{c.body}</p>}
                      </div>
                      {(admin || c.author === me.id) && (
                        <button type="button" className="icon" aria-label={tx("Delete")} onClick={() => send({ action: "feedUncomment", id: r.id, comment: c.id })}>
                          <Trash2 />
                        </button>
                      )}
                    </div>
                  ))}
                  <form
                    className="feed-reply"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await send({ action: "feedComment", id: r.id, body: comment[r.id] || "" })) setComment({ ...comment, [r.id]: "" });
                    }}
                  >
                    <RichText value={comment[r.id] || ""} onChange={(v) => setComment({ ...comment, [r.id]: v })} rows={2} max={1500} label={tx("Write a comment")} placeholder={tx("Write a comment…")} />
                    <button className="btn small" disabled={busy || !textOf(comment[r.id] || "").trim()}>
                      {tx("Send")}
                    </button>
                  </form>
                </div>
              )}
            </article>
          );
        })
      )}
    </section>
  );
}
