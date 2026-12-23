import crypto from "crypto";
import type { NextRequest } from "next/server";

export type DetectedImageType = "image/jpeg" | "image/png" | "image/webp" | null;

/**
 * Inspect actual binary magic bytes instead of trusting client-supplied MIME types.
 */
export function detectImageMimeFromBytes(buffer: Buffer): DetectedImageType {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Compute SHA-256 hash of an uploaded receipt to detect duplicate/reused screenshots.
 */
export function computeFileSha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * Verify request Origin/Referer matches the host to mitigate CSRF attacks.
 */
export function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) {
    // Allow non-browser or same-origin calls without an Origin header only if Sec-Fetch-Site isn't cross-site
    const fetchSite = request.headers.get("sec-fetch-site");
    return fetchSite !== "cross-site";
  }
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}
