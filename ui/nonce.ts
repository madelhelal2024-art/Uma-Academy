// A preview drawn in place (an iframe's srcdoc) keeps the page's strict
// Content-Security-Policy, which runs only scripts that carry the page's
// nonce. Scripts expose it as a property (the attribute reads empty).
export const pageNonce = () =>
  typeof document === "undefined"
    ? ""
    : (document.querySelector("script[nonce]") as HTMLScriptElement | null)?.nonce || "";

// The page's nonce on every script tag of a preview's HTML.
export const withNonce = (html: string, nonce = pageNonce()) =>
  /^[A-Za-z0-9+/=]+$/.test(nonce) ? html.replace(/<script\b(?![^>]*\bnonce=)/g, '<script nonce="' + nonce + '"') : html;
