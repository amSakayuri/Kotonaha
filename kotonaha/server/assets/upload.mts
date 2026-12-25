import type { FastifyRequest } from "fastify";
import sharp from "sharp";
import { AuthHttpError } from "../auth/contract.mjs";

const maxBytes = 10 * 1024 * 1024;
const maxPixels = 20_000_000;
export const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];
const invalid = () => new AuthHttpError(400, "INVALID_REQUEST", "Provide one valid image in the file field.");
const unsupported = () => new AuthHttpError(415, "INVALID_REQUEST", "Unsupported or mismatched image type.");

async function validateImage(content: Uint8Array, mimeType: string) {
  if (!imageTypes.includes(mimeType)) {
    throw unsupported();
  }
  const image = sharp(content, { animated: true, limitInputPixels: maxPixels, failOn: "warning" });
  const metadata = await image.metadata();
  const format = metadata.format === "heif" && metadata.compression === "av1" ? "avif" : metadata.format;
  if (mimeType !== "image/" + format) throw unsupported();
  // Decode all frames to reject broken payloads, but retain the original animation and encoding.
  await image.resize({ width: 1, withoutEnlargement: true }).raw().toBuffer();
}

export async function readUpload(request: FastifyRequest) {
  if (!request.isMultipart()) throw unsupported();
  try {
    let file;
    for await (const part of request.parts({ limits: { files: 1, fields: 0, fileSize: maxBytes + 1, parts: 2 } })) {
      if (part.type !== "file" || part.fieldname !== "file" || file) throw invalid();
      const name = part.filename.trim();
      if (!name || name.length > 255 || /[\p{Cc}\\/]/u.test(name)) throw invalid();
      const content = await part.toBuffer();
      if (content.length > maxBytes) throw new AuthHttpError(413, "INVALID_REQUEST", "Image exceeds 10 MiB.");
      if (!content.length) throw invalid();
      file = { name, mimeType: part.mimetype, size: content.length, content: new Uint8Array(content) };
    }
    if (!file) throw invalid();
    await validateImage(file.content, file.mimeType);
    return file;
  } catch (error) {
    if (error instanceof AuthHttpError) throw error;
    if (error instanceof request.server.multipartErrors.RequestFileTooLargeError) throw error;
    throw invalid();
  }
}
