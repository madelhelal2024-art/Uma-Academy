// Embeds a lesson may show in a frame: known video and activity providers
// only. Anything else is shown as a link that opens in a new tab.
const providers: [RegExp, (m: RegExpMatchArray) => string][] = [
  [
    /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,20})/i,
    (m) => "https://www.youtube-nocookie.com/embed/" + m[1],
  ],
  [
    /^https:\/\/(?:www\.)?vimeo\.com\/(\d{4,12})/i,
    (m) => "https://player.vimeo.com/video/" + m[1],
  ],
  [/^(https:\/\/player\.vimeo\.com\/video\/\d{4,12})/i, (m) => m[1]],
  [
    /^https:\/\/muse\.ai\/(?:v|embed)\/([A-Za-z0-9]{5,20})/i,
    (m) => "https://muse.ai/embed/" + m[1],
  ],
  [/^(https:\/\/h5p\.org\/h5p\/embed\/\d+)/i, (m) => m[1]],
  [/^(https:\/\/[\w-]+\.h5p\.com\/content\/\d+\/embed)/i, (m) => m[1]],
  [/^(https:\/\/wordwall\.net\/embed\/[\w?=&-]+)/i, (m) => m[1]],
  [/^(https:\/\/view\.genial\.ly\/[\w/-]+)/i, (m) => m[1]],
  [
    /^(https:\/\/docs\.google\.com\/(?:presentation|document|forms)\/d\/(?:e\/)?[\w-]+)/i,
    (m) => m[1] + (/presentation/.test(m[1]) ? "/embed" : "/preview"),
  ],
  [
    /^(https:\/\/www\.canva\.com\/design\/[\w-]+\/[\w-]+\/view)/i,
    (m) => m[1] + "?embed",
  ],
  // Files shared from Google Drive (PDFs, videos) in Drive's own viewer.
  [
    /^https:\/\/drive\.google\.com\/file\/d\/([\w-]{10,})/i,
    (m) => "https://drive.google.com/file/d/" + m[1] + "/preview",
  ],
  // PowerPoint and Word files at a public address, in Microsoft's viewer.
  [
    /^(https:\/\/view\.officeapps\.live\.com\/op\/embed\.aspx\?src=https%3A%2F%2F[\w%.~-]+)$/i,
    (m) => m[1],
  ],
];
// Frame hosts, for the Content-Security-Policy frame-src list.
export const embedHosts = [
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
  "https://muse.ai",
  "https://h5p.org",
  "https://*.h5p.com",
  "https://wordwall.net",
  "https://view.genial.ly",
  "https://docs.google.com",
  "https://www.canva.com",
  "https://drive.google.com",
  "https://view.officeapps.live.com",
];
// A pasted <iframe src="…"> or a plain link, reduced to its address.
export function linkFromEmbed(input: string) {
  const v = input.trim();
  const m = /<iframe[^>]*\ssrc=["']([^"']+)["']/i.exec(v);
  return (m ? m[1] : v).replace(/&amp;/g, "&");
}
export function embedUrl(url?: string) {
  if (!url) return "";
  for (const [re, make] of providers) {
    const m = url.match(re);
    if (m) return make(m);
  }
  return "";
}

// PDFs on the original site, which lessons imported from it still link to;
// /api/files/remote serves them so they open inside the lesson.
export function remotePdf(url?: string) {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      (u.hostname === "uma-academy.example" || u.hostname === "www.uma-academy.example") &&
      /\.pdf$/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}
