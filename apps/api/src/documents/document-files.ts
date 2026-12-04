import { BadRequestException } from "@nestjs/common";
import { extname } from "node:path";

const pdf = "application/pdf";
const office = {
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
} as const;

export function cleanDocumentName(name: string) {
  const clean = name.replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, "").trim();
  if (!clean || /^\.+$/.test(clean) || clean.length > 180) throw new BadRequestException("Enter a valid file name (up to 180 characters).");
  return clean;
}

export function identifyFile(name: string, bytes: Buffer) {
  const ext = extname(name).toLowerCase();
  const matches = (hex: string) => bytes.subarray(0, hex.length / 2).equals(Buffer.from(hex, "hex"));
  if (ext === ".pdf" && matches("255044462d")) return pdf;
  if (ext === ".png" && matches("89504e470d0a1a0a")) return "image/png";
  if ([".jpg", ".jpeg"].includes(ext) && matches("ffd8ff")) return "image/jpeg";
  if (ext === ".gif" && (matches("474946383761") || matches("474946383961"))) return "image/gif";
  if (ext === ".webp" && matches("52494646") && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (ext === ".bmp" && matches("424d")) return "image/bmp";

  const officeMime = office[ext as keyof typeof office];
  if (officeMime && (ext.endsWith("x") ? matches("504b0304") : matches("d0cf11e0a1b11ae1"))) return officeMime;

  throw new BadRequestException("Choose a valid PDF, Word, Excel, PowerPoint, PNG, JPEG, GIF, WebP, or BMP file.");
}

export const canPreview = (mime: string) => mime === pdf || mime.startsWith("image/");
