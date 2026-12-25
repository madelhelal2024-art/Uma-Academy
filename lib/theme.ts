// Light and dark themes. The visitor's choice is kept in this browser
// ("ala-theme"); without one, the device's setting decides. This script runs
// in <head> before anything is drawn, so a dark page never flashes white.
export const THEME_BOOT =
  "(function(){try{var t=localStorage.getItem('ala-theme');" +
  "if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';" +
  "document.documentElement.setAttribute('data-theme',t)}catch(e){}})()";
// A dashboard address such as /lms/admin#person/… names its page after the #,
// which the server never sees: it draws the Dashboard first. This marks the
// page before anything is drawn, so a loading sign shows instead of the wrong
// page until the Portal opens the right one and removes the mark. An address
// that also says ?open= (ui/links.ts) is drawn right by the server: no mark.
export const OPENING_BOOT =
  "if(/^\\/lms(\\/|$)/.test(location.pathname)&&location.hash.length>1&&location.hash!=='#Dashboard'" +
  "&&location.hash!=='#'+new URLSearchParams(location.search).get('open'))" +
  "document.documentElement.setAttribute('data-opening','')";
