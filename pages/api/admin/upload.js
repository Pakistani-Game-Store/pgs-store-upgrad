import { put } from "@vercel/blob";
import { requireAnyStaffRequest } from "../../../lib/staff-auth";
import { isSameOriginRequest } from "../../../lib/admin-auth";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "8mb",
    },
  },
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function hasValidSignature(buffer, type) {
  if (type === "image/jpeg") return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (type === "image/png") return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp") return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (type === "image/gif") return buffer.length >= 6 && ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6));
  return false;
}

export default async function handler(req, res) {
  const staff = await requireAnyStaffRequest(req, res, ["products.create", "products.edit"]);
  if (!staff) return;
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: "Request origin rejected." });
  }

  const { file, contentType, fileName } = req.body || {};
  if (typeof file !== "string" || !ALLOWED_TYPES.has(contentType)) {
    return res.status(400).json({ ok: false, error: "Choose a JPEG, PNG, WebP or GIF image." });
  }

  try {
    const buffer = Buffer.from(file, "base64");
    if (!buffer.length || buffer.length > MAX_FILE_BYTES) {
      return res.status(400).json({ ok: false, error: "Image must be 5 MB or smaller." });
    }
    if (!hasValidSignature(buffer, contentType)) {
      return res.status(400).json({ ok: false, error: "The selected file is not a valid supported image." });
    }

    const safeName = typeof fileName === "string"
      ? fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-80)
      : "product-image";
    const blob = await put("products/" + (safeName || "product-image"), buffer, {
      access: "public",
      addRandomSuffix: true,
      contentType,
    });
    return res.status(200).json({ ok: true, url: blob.url });
  } catch (error) {
    console.error("[admin-upload] Upload failed:", error.message);
    return res.status(503).json({ ok: false, error: "Image upload failed. Check the Blob connection and try again." });
  }
}
