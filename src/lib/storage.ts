/**
 * URL for an object in a public Storage bucket. Points at our own domain
 * (`/media/<bucket>/<path>`, proxied to Supabase by a rewrite in
 * next.config.ts) so visitors never load images from *.supabase.co.
 */
export function publicStorageUrl(bucket: string, path: string | null | undefined) {
  if (!path) return null;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `/media/${bucket}/${encoded}`;
}
