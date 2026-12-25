// Pictures are made smaller in the browser before upload: at most 2000 px
// on the longest side, as WebP, so large photos fit the 4 MB upload limit.
async function shrink(file: File): Promise<File> {
  if (
    !/^image\/(png|jpe?g|webp)$/.test(file.type) ||
    typeof document === "undefined"
  )
    return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1500000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob | null = await new Promise((done) =>
    canvas.toBlob(done, "image/webp", 0.86),
  );
  if (!blob || blob.type !== "image/webp" || blob.size >= file.size)
    return file;
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", {
    type: "image/webp",
  });
}
// Groups of large records (heavyKinds in lib/domain.ts) this browser has not
// opened yet: answers leave them out, so every load and save stays small.
export const skipping = new Set<string>();
export async function api(p?: any) {
  if (p instanceof FormData) {
    const f = p.get("file");
    if (f instanceof File) p.set("file", await shrink(f));
  }
  const form = p instanceof FormData;
  const res = await fetch("/api/academy", {
    method: p ? "POST" : "GET",
    headers: {
      ...(!form ? { "content-type": "application/json" } : {}),
      "X-Academy": "1",
      ...(skipping.size ? { "X-Skip": [...skipping].join(",") } : {}),
    },
    body: p ? (form ? p : JSON.stringify(p)) : undefined,
    cache: "no-store",
  });
  // A refused upload can come back as a plain page, not JSON.
  let json = await res.json().catch(() => ({
    error:
      res.status === 413
        ? "The file is larger than 4 MB. Choose a smaller file."
        : "Please try again",
  }));
  if (!res.ok) {
    if (res.status === 401 && p?.action !== "login") location.assign("/login");
    throw Error(json.error || "Please try again");
  }
  return json;
}

// The course architect: proposals only, nothing is saved.
export async function ai(p: any) {
  const form = p instanceof FormData;
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: form
      ? { "X-Academy": "1" }
      : { "content-type": "application/json", "X-Academy": "1" },
    body: form ? p : JSON.stringify(p),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({
    error:
      res.status === 413
        ? "The PDF is larger than 4 MB. Choose fewer pages."
        : res.status === 504
          ? "The document took too long to read. Choose fewer pages."
          : "Please try again",
  }));
  if (!res.ok) {
    if (res.status === 401) location.assign("/login");
    throw Error(json.error || "Please try again");
  }
  return json;
}
