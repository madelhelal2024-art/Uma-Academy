// Unsaved work in an editor (a question, a quiz): leaving the page, moving
// to another dashboard page, or closing the editor asks first.
import { tx } from "./i18n";

let dirty = false;
let listening = false;
function warn(e: BeforeUnloadEvent) {
  if (!dirty) return;
  e.preventDefault();
  // Browsers show their own wording; the value only has to be set.
  e.returnValue = "";
}
export function markDirty(on: boolean) {
  dirty = on;
  if (typeof window !== "undefined" && !listening) {
    window.addEventListener("beforeunload", warn);
    listening = true;
  }
}
export function isDirty() {
  return dirty;
}
// True when it is fine to leave: nothing unsaved, or the person agreed.
export function leaveOk() {
  if (!dirty) return true;
  const ok = window.confirm(tx("Unsaved changes will be lost. Leave anyway?"));
  if (ok) dirty = false;
  return ok;
}
