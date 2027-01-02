import { createHash } from "node:crypto";
import { isIP } from "node:net";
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

export async function isCloudinaryImageAvailable(url?: string | null): Promise<boolean> {
  if (!configured || !isCloudinaryImageUrl(url) || !url) return false;
  try {
    const response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok && (response.headers.get("content-type") ?? "").startsWith("image/");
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
        overwrite: true,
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

export type UploadedImage = { url: string; contentHash: string };

export function isSupportedImageBuffer(buffer: Buffer): boolean {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
  if (buffer.length >= 6 && ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))) return true;
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return true;
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp" &&
      ["avif", "avis"].includes(buffer.toString("ascii", 8, 12))) return true;
  return false;
}

function validatePublicHttpsUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Image source URL is invalid.");
  }
  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || !hostname || hostname === "localhost" ||
      hostname.endsWith(".local") || hostname.endsWith(".internal") || isIP(hostname)) {
    throw new Error("Image source must be a public HTTPS URL.");
  }
  return url;
}

export async function uploadImageFromUrlWithHash(
  sourceUrl: string,
  imageIdentity: string,
  existingImageUrl?: string | null,
): Promise<UploadedImage | null> {
  if (!configured) {
    console.warn("[cloudinary] Storage is not configured; keeping the source image URL.");
    return null;
  }

  validatePublicHttpsUrl(sourceUrl);
  const response = await fetch(sourceUrl, { redirect: "follow", signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Image download failed (${response.status})`);
  validatePublicHttpsUrl(response.url);
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  if (!contentType.toLowerCase().startsWith("image/") && contentType !== "application/octet-stream") {
    throw new Error(`Source is not an image (${contentType})`);
  }

  const maxBytes = 20 * 1024 * 1024;
  const announcedLength = Number(response.headers.get("content-length") ?? 0);
  if (announcedLength > maxBytes) throw new Error(`Image exceeds ${maxBytes} bytes`);
  if (!response.body) throw new Error("Image response has no body.");
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let byteLength = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    byteLength += value.byteLength;
    if (byteLength > maxBytes) {
      await reader.cancel();
      throw new Error(`Image exceeds ${maxBytes} bytes`);
    }
    chunks.push(Buffer.from(value));
  }
  const buffer = Buffer.concat(chunks, byteLength);
  if (!isSupportedImageBuffer(buffer)) throw new Error("Downloaded file is not a supported raster image.");

  const identityHash = createHash("sha256").update(imageIdentity).digest("hex");
  const contentHash = createHash("sha256").update(buffer).digest("hex");
  const publicId = `junai/covers/${identityHash}-${contentHash}`;

  // Google Sheets CellImage content URLs expire and can change on every read.
  // Hashing the bytes keeps identical covers from being uploaded repeatedly.
  if (
    isCloudinaryImageUrl(existingImageUrl) &&
    getPublicId(existingImageUrl!) === publicId &&
    await isCloudinaryImageAvailable(existingImageUrl)
  ) {
    return { url: existingImageUrl!, contentHash };
  }
  return { url: await uploadBuffer(buffer, publicId), contentHash };
}

export async function uploadImageFromUrl(
  sourceUrl: string,
  imageIdentity: string,
  existingImageUrl?: string | null,
): Promise<string | null> {
  const result = await uploadImageFromUrlWithHash(sourceUrl, imageIdentity, existingImageUrl);
  return result?.url ?? null;
}

export async function uploadUserAvatar(buffer: Buffer, userId: string): Promise<string> {
  if (!configured) throw new Error("Avatar storage is not configured.");
  if (buffer.byteLength > 5 * 1024 * 1024) throw new Error("Ảnh đại diện tối đa 5 MB.");
  const identityHash = createHash("sha256").update(userId).digest("hex").slice(0, 24);
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      resource_type: "image",
      public_id: `junai/avatars/${identityHash}`,
      overwrite: true,
      unique_filename: false,
      transformation: [{ width: 512, height: 512, crop: "fill", gravity: "face", quality: "auto", fetch_format: "auto" }],
    }, (error, result) => {
      if (error) reject(error);
      else if (!result?.secure_url) reject(new Error("Cloudinary không trả về URL avatar."));
      else resolve(result.secure_url);
    });
    stream.end(buffer);
  });
}
