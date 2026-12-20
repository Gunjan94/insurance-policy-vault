import type { SourceKind } from "./types";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"];

export class FileExtractionError extends Error {}

export function fileExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index).toLowerCase() : "";
}

export function sourceKindFor(name: string): SourceKind {
  const ext = fileExtension(name);
  if (ext === ".pdf") return "pdf";
  if (ext === ".docx") return "docx";
  return "txt";
}

/** Reads a policy file entirely in the browser. Nothing is uploaded anywhere. */
export async function extractTextFromFile(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) {
    throw new FileExtractionError(`${file.name} is larger than 10 MB. Paste the relevant sections instead.`);
  }
  const ext = fileExtension(file.name);
  let text: string;
  if (ext === ".txt" || ext === ".md") {
    text = await file.text();
  } else if (ext === ".pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const data = new Uint8Array(await file.arrayBuffer());
    let document;
    try {
      document = await pdfjs.getDocument({ data }).promise;
    } catch {
      throw new FileExtractionError(`${file.name} could not be opened. It may be encrypted or damaged.`);
    }
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      let pageText = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        pageText += item.str;
        pageText += item.hasEOL ? "\n" : " ";
      }
      pages.push(pageText.trim());
    }
    text = pages.join("\n");
  } else if (ext === ".docx") {
    const mammoth = await import("mammoth");
    try {
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      text = result.value;
    } catch {
      throw new FileExtractionError(`${file.name} could not be read as a .docx file.`);
    }
  } else {
    throw new FileExtractionError(`${file.name}: choose a PDF, DOCX, TXT or Markdown file. Older .doc files are not supported.`);
  }

  const cleaned = text.split("\u0000").join(" ").replace(/\r\n?/g, "\n").trim();
  if (cleaned.length < 40) {
    throw new FileExtractionError(
      `${file.name} has too little readable text. If it is a scanned PDF, paste the text instead: PolicyLens does not do OCR.`,
    );
  }
  return cleaned;
}
