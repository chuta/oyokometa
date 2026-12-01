import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { LIMITS } from "@oyokometa/config";
import sharp from "sharp";
import { METADATA_PRODUCER, type MetadataResult } from "./metadata.js";

const execFileAsync = promisify(execFile);

export const PDF_MANY_PAGES_MESSAGE = "This PDF has more than one page. Upload a single-page file.";
export const PDF_UNREADABLE_MESSAGE = "This PDF could not be read.";
export const PDF_RENDER_NOTE = "This image is a render of the PDF, not the original camera file.";
export const PDF_CHECK_NOTE = "This check describes a render of the PDF, not the original camera file.";
export const PDF_RENDERER = "poppler-pdftoppm";

const RENDER_LONGEST_SIDE = 1200;
const GENERATOR_RE = /midjourney|dall-e|stable diffusion|firefly|chatgpt|sora|imagen|synthetic/i;

type ExecFailure = NodeJS.ErrnoException & { stdout?: string | Buffer; killed?: boolean; signal?: string };

function coded(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

/** Page count from an ExifTool `-G -n` record. Missing or non-integer counts are unreadable. */
export function pageCountFromPdfTags(raw: Record<string, unknown>): number | null {
  const value = raw["PDF:PageCount"] ?? raw["PageCount"];
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
}

/**
 * A PDF continues only when ExifTool read exactly one page.
 * Any larger count is refused. A missing count means the file did not parse.
 */
export function assertSinglePdfPage(raw: Record<string, unknown>): { pageCount: 1 } {
  const pageCount = pageCountFromPdfTags(raw);
  if (pageCount === 1) return { pageCount: 1 };
  if (pageCount != null && pageCount > 1) throw coded("validation_error", PDF_MANY_PAGES_MESSAGE);
  throw coded("corrupt", PDF_UNREADABLE_MESSAGE);
}

function parseExiftoolJson(stdout: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw coded("corrupt", PDF_UNREADABLE_MESSAGE);
  }
  const row = Array.isArray(parsed) ? parsed[0] : null;
  if (!row || typeof row !== "object") throw coded("corrupt", PDF_UNREADABLE_MESSAGE);
  return row as Record<string, unknown>;
}

async function readPdfTags(buf: Buffer): Promise<Record<string, unknown>> {
  const tmp = join(tmpdir(), `okm-${randomUUID()}.pdf`);
  try {
    await writeFile(tmp, buf);
    try {
      const { stdout } = await execFileAsync("exiftool", ["-json", "-G", "-n", tmp], {
        timeout: 15_000,
        maxBuffer: 8 * 1024 * 1024,
      });
      return parseExiftoolJson(stdout);
    } catch (err) {
      const failure = err as ExecFailure;
      if (failure.code === "ENOENT") {
        throw coded("service_unavailable", "The service is temporarily unavailable.");
      }
      if (failure.killed || failure.signal === "SIGTERM" || failure.code === "ETIMEDOUT") {
        throw coded("timeout", "Analysis timed out. You were not charged.");
      }
      const stdout = Buffer.isBuffer(failure.stdout) ? failure.stdout.toString("utf8") : failure.stdout ?? "";
      if (!stdout.trim()) throw coded("corrupt", PDF_UNREADABLE_MESSAGE);
      return parseExiftoolJson(stdout);
    }
  } finally {
    await unlink(tmp).catch(() => undefined);
  }
}

export type PdfDocumentFields = {
  producer?: string;
  creator?: string;
  version?: string;
  created?: string;
  modified?: string;
};

function tagText(raw: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = raw[key];
    if (value != null && String(value).trim() !== "") return String(value).trim();
  }
  return undefined;
}

/** Document fields only. These are not camera make, model, or editor metadata. */
export function documentFieldsFromPdfTags(raw: Record<string, unknown>): PdfDocumentFields {
  return {
    producer: tagText(raw, "PDF:Producer", "Producer"),
    creator: tagText(raw, "PDF:Creator", "Creator"),
    version: tagText(raw, "PDF:PDFVersion", "PDFVersion"),
    created: tagText(raw, "PDF:CreateDate", "CreateDate"),
    modified: tagText(raw, "PDF:ModifyDate", "ModifyDate"),
  };
}

export function embeddedCameraLabel(make?: string, model?: string): string | null {
  const name = `${make ?? ""} ${model ?? ""}`.trim();
  return name ? `From an embedded image: ${name}` : null;
}

export function documentGeneratorStrings(fields: PdfDocumentFields): string[] {
  const hits: string[] = [];
  if (fields.producer && GENERATOR_RE.test(fields.producer)) hits.push(`PDF:Producer=${fields.producer.slice(0, 200)}`);
  if (fields.creator && GENERATOR_RE.test(fields.creator)) hits.push(`PDF:Creator=${fields.creator.slice(0, 200)}`);
  return hits;
}

export function pdfDocumentMetadata(raw: Record<string, unknown>): MetadataResult {
  const fields = documentFieldsFromPdfTags(raw);
  const timestamps: MetadataResult["timestamps"] = [];
  if (fields.created) timestamps.push({ field: "PDF:CreateDate", value: fields.created });
  if (fields.modified) timestamps.push({ field: "PDF:ModifyDate", value: fields.modified });
  return {
    raw,
    producer: `${METADATA_PRODUCER}+exiftool`,
    gps: null,
    generatorStrings: documentGeneratorStrings(fields),
    timestamps,
    hasExif: false,
    screenshotHint: false,
    scannerHint: false,
    thumbnailMismatch: false,
  };
}

/** Parse a PDF and require exactly one page. Does not render the page. */
export async function readSinglePagePdf(buf: Buffer): Promise<{ pageCount: 1; tags: Record<string, unknown> }> {
  const tags = await readPdfTags(buf);
  const page = assertSinglePdfPage(tags);
  return { pageCount: page.pageCount, tags };
}

/** JPEG of page 1. The raw PDF is not decoded by Sharp. */
export async function renderPdfPage(buf: Buffer): Promise<{ jpeg: Buffer; width: number; height: number }> {
  const dir = await mkdtemp(join(tmpdir(), "okm-pdf-"));
  const input = join(dir, "in.pdf");
  const prefix = join(dir, "page");
  try {
    await writeFile(input, buf);
    try {
      await execFileAsync(
        "pdftoppm",
        ["-jpeg", "-f", "1", "-l", "1", "-scale-to", String(RENDER_LONGEST_SIDE), "-singlefile", input, prefix],
        { timeout: 15_000, maxBuffer: 8 * 1024 * 1024 },
      );
    } catch (err) {
      throw renderFailure(err as ExecFailure);
    }
    let jpeg: Buffer;
    try {
      jpeg = await readFile(`${prefix}.jpg`);
    } catch {
      throw coded("corrupt", PDF_UNREADABLE_MESSAGE);
    }
    if (jpeg.length < 3 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw coded("corrupt", PDF_UNREADABLE_MESSAGE);
    const preview = await sharp(jpeg, { failOn: "none", limitInputPixels: LIMITS.maxMegapixels * 1_000_000 })
      .rotate()
      .resize({ width: RENDER_LONGEST_SIDE, height: RENDER_LONGEST_SIDE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    const meta = await sharp(preview).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width < 1 || height < 1) throw coded("corrupt", PDF_UNREADABLE_MESSAGE);
    if (width * height > LIMITS.maxMegapixels * 1_000_000 || Math.max(width, height) > LIMITS.maxLongestSidePx) {
      throw coded("too_large", "This file exceeds the size or dimension limit.");
    }
    return { jpeg: preview, width, height };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function renderFailure(failure: ExecFailure): Error {
  if (failure.code === "ENOENT") return coded("service_unavailable", "The service is temporarily unavailable.");
  if (failure.killed || failure.signal === "SIGTERM" || failure.code === "ETIMEDOUT") {
    return coded("timeout", "Analysis timed out. You were not charged.");
  }
  return coded("corrupt", PDF_UNREADABLE_MESSAGE);
}

/** Embedded images only. A PDF with none returns an empty list. */
export async function extractEmbeddedImages(buf: Buffer): Promise<Buffer[]> {
  const dir = await mkdtemp(join(tmpdir(), "okm-emb-"));
  const input = join(dir, "in.pdf");
  try {
    await writeFile(input, buf);
    try {
      await execFileAsync("exiftool", ["-a", "-b", "-W", join(dir, "emb%c.%s"), "-EmbeddedImage", input], {
        timeout: 15_000,
        maxBuffer: 8 * 1024 * 1024,
      });
    } catch (err) {
      const failure = err as ExecFailure;
      if (failure.code === "ENOENT") throw coded("service_unavailable", "The service is temporarily unavailable.");
      if (failure.killed || failure.signal === "SIGTERM" || failure.code === "ETIMEDOUT") {
        throw coded("timeout", "Analysis timed out. You were not charged.");
      }
    }
    const names = (await readdir(dir)).filter((name) => name !== "in.pdf").slice(0, 4);
    const images: Buffer[] = [];
    for (const name of names) {
      const bytes = await readFile(join(dir, name));
      if (bytes.length > 32 && bytes.length <= LIMITS.maxFileBytes) images.push(bytes);
    }
    return images;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
