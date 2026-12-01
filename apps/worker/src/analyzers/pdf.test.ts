import { execFile } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  assertSinglePdfPage,
  documentFieldsFromPdfTags,
  documentGeneratorStrings,
  embeddedCameraLabel,
  pdfDocumentMetadata,
  PDF_MANY_PAGES_MESSAGE,
  PDF_UNREADABLE_MESSAGE,
  readSinglePagePdf,
  renderPdfPage,
} from "./pdf.js";

function pdf(pageCount: number): Buffer {
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    `2 0 obj\n<< /Type /Pages /Count ${pageCount} /Kids [${Array.from({ length: pageCount }, (_, i) => `${i + 3} 0 R`).join(" ")}] >>\nendobj\n`,
    ...Array.from(
      { length: pageCount },
      (_, i) => `${i + 3} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\n`,
    ),
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(body));
    body += object;
  }
  const startxref = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF\n`;
  return Buffer.from(body);
}

function hasExiftool(): Promise<boolean> {
  return new Promise((resolve) => {
    execFile("exiftool", ["-ver"], (err) => resolve(!err));
  });
}

describe("single-page PDF gate", () => {
  it("accepts a record with exactly one page", () => {
    expect(assertSinglePdfPage({ "PDF:PageCount": 1 })).toEqual({ pageCount: 1 });
    expect(assertSinglePdfPage({ PageCount: "1" })).toEqual({ pageCount: 1 });
  });

  it("refuses two or more pages before any findings", () => {
    expect(() => assertSinglePdfPage({ "PDF:PageCount": 2 })).toThrow(PDF_MANY_PAGES_MESSAGE);
    expect(() => assertSinglePdfPage({ "PDF:PageCount": 2 })).toThrowError(
      expect.objectContaining({ code: "validation_error" }),
    );
  });

  it("treats a missing or zero page count as a failed parse", () => {
    expect(() => assertSinglePdfPage({})).toThrow(PDF_UNREADABLE_MESSAGE);
    expect(() => assertSinglePdfPage({ "PDF:PageCount": 0 })).toThrowError(
      expect.objectContaining({ code: "corrupt" }),
    );
    expect(() => assertSinglePdfPage({ "ExifTool:Error": "File format error" })).toThrow(PDF_UNREADABLE_MESSAGE);
  });

  it("keeps producer and creator as document fields", () => {
    const fields = documentFieldsFromPdfTags({
      "PDF:Producer": "Adobe PDF Library",
      "PDF:Creator": "Polling unit scanner",
      "PDF:PDFVersion": 1.7,
      "PDF:CreateDate": "2026:02:21 18:04:00",
      "PDF:ModifyDate": "2026:02:21 18:05:00",
    });
    expect(fields).toEqual({
      producer: "Adobe PDF Library",
      creator: "Polling unit scanner",
      version: "1.7",
      created: "2026:02:21 18:04:00",
      modified: "2026:02:21 18:05:00",
    });
    expect(embeddedCameraLabel("Apple", "iPhone 14")).toBe("From an embedded image: Apple iPhone 14");
    expect(embeddedCameraLabel()).toBeNull();
    expect(documentGeneratorStrings({ producer: "ChatGPT" })).toEqual(["PDF:Producer=ChatGPT"]);
    const meta = pdfDocumentMetadata({ "PDF:Producer": "Adobe PDF Library", "PDF:CreateDate": "2026:02:21 18:04:00" });
    expect(meta.make).toBeUndefined();
    expect(meta.model).toBeUndefined();
    expect(meta.software).toBeUndefined();
    expect(meta.timestamps.map((stamp) => stamp.field)).toEqual(["PDF:CreateDate"]);
  });

  it("renders one page when poppler is installed, and fails closed when it is not", async () => {
    const poppler = await new Promise<boolean>((resolve) => {
      execFile("pdftoppm", ["-v"], (err) => {
        const code = err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : "";
        resolve(code !== "ENOENT");
      });
    });
    if (!poppler) {
      await expect(renderPdfPage(pdf(1))).rejects.toMatchObject({ code: "service_unavailable" });
      return;
    }
    const page = await renderPdfPage(pdf(1));
    expect(page.jpeg.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(page.width).toBeGreaterThan(0);
    expect(page.height).toBeGreaterThan(0);
  });

  it("reads a synthetic PDF when ExifTool is installed, and fails closed when it is not", async () => {
    if (await hasExiftool()) {
      await expect(readSinglePagePdf(pdf(1))).resolves.toMatchObject({ pageCount: 1 });
      await expect(readSinglePagePdf(pdf(2))).rejects.toMatchObject({
        code: "validation_error",
        message: PDF_MANY_PAGES_MESSAGE,
      });
      await expect(readSinglePagePdf(Buffer.from("%PDF-not-a-document"))).rejects.toMatchObject({
        code: "corrupt",
      });
      return;
    }
    await expect(readSinglePagePdf(pdf(1))).rejects.toMatchObject({ code: "service_unavailable" });
    await expect(renderPdfPage(pdf(1))).rejects.toMatchObject({ code: "service_unavailable" });
  });
});
