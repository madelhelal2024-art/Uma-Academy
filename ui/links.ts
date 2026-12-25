// Links to one person's or one class's own page in the dashboard. The part
// after # never reaches the server, so the same name also travels as ?open=:
// the server then draws that page straight away instead of the Dashboard.
const open = (name: string) => "?open=" + name + "#" + name;
export const personLink = (id?: string) => open("person/" + id);
export const classLink = (id: string) => open("class/" + id);
