import { createHash } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;
const configured = Boolean(cloudName && apiKey && apiSecret);

if (configured) {
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
}

export function isCloudinaryImageUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname === "res.cloudinary.com" && parsed.pathname.includes("/image/upload/");
  } catch {
    return false;
  }
}

function getPublicId(url: string): string | null {
  try {
    const pathname = new URL(url).pathname;
    const marker = "/image/upload/";
    const markerIndex = pathname.indexOf(marker);
    if (markerIndex < 0) return null;
    const parts = pathname.slice(markerIndex + marker.length).split("/");
    if (parts[0]?.startsWith("v") && /^v\d+$/.test(parts[0])) parts.shift();
    const publicId = parts.join("/").replace(/\.[a-z0-9]+$/i, "");
    return publicId ? decodeURIComponent(publicId) : null;
  } catch {
    return null;
  }
}

export async function deleteCloudinaryImage(url?: string | null): Promise<void> {
  if (!configured || !url || !isCloudinaryImageUrl(url)) return;
  const publicId = getPublicId(url);
  if (!publicId) return;
  await cloudinary.uploader.destroy(publicId, { resource_type: "image", invalidate: true });
}

function uploadBuffer(buffer: Buffer, publicId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "image",
        public_id: publicId,
        overwrite: false,
        unique_filename: false,
        use_filename: false,
      },
      (error, result) => {
        if (error) reject(error);
        else if (!result?.secure_url) reject(new Error("Cloudinary did not return a secure image URL"));
        else resolve(result.secure_url);
      },
    );
    stream.end(buffer);
  });
}

export async function uploadImageFromUrl(sourceUrl: string, imageIdentity: string): Promise<string | null> {
  if (!configured) {
    console.warn("[cloudinary] Storage is not configured; keeping the source image URL.");
    return null;
  }

  const response = await fetch(sourceUrl, { redirect: "follow", signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Image download failed (${response.status})`);
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  if (!contentType.toLowerCase().startsWith("image/")) throw new Error(`Source is not an image (${contentType})`);

  const buffer = Buffer.from(await response.arrayBuffer());
  const maxBytes = 20 * 1024 * 1024;
  if (buffer.byteLength > maxBytes) throw new Error(`Image exceeds ${maxBytes} bytes`);

  const identityHash = createHash("sha256").update(imageIdentity).digest("hex").slice(0, 20);
  const sourceHash = createHash("sha256").update(sourceUrl).digest("hex").slice(0, 20);
  return uploadBuffer(buffer, `junai/covers/${identityHash}-${sourceHash}`);
}
