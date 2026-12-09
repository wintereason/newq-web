import { unzipSync } from "fflate";

const MAX_FILE = 20 * 1024 * 1024;
const MAX_XML = 8 * 1024 * 1024;
const MAX_TEXT = 100_000;
const MAX_PAGES = 20;
const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const SLIDE_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const SLIDE_PATH = /^ppt\/slides\/slide(\d+)\.xml$/;

function paragraphs(xml: Uint8Array, namespace: string) {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(xml), "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("This document contains invalid XML.");
  return Array.from(doc.getElementsByTagNameNS(namespace, "p"), (p) =>
    Array.from(p.getElementsByTagNameNS(namespace, "t"), (run) => run.textContent ?? "").join("")
  ).filter(Boolean).join("\n");
}

function readOffice(data: Uint8Array, slides: boolean) {
  let totalXml = 0;
  let skippedSlides = false;
  const entries = unzipSync(data, {
    filter: ({ name, originalSize }) => {
      if (!(slides ? SLIDE_PATH.test(name) : name === "word/document.xml")) return false;
      if (slides && Number(name.match(SLIDE_PATH)?.[1]) > MAX_PAGES) {
        skippedSlides = true;
        return false;
      }
      totalXml += originalSize;
      if (totalXml > MAX_XML) throw new Error("The document expands beyond the browser import limit.");
      return true;
    },
  });
  if (!slides) return { text: entries["word/document.xml"] ? paragraphs(entries["word/document.xml"], WORD_NS) : "", limited: false };
  const sorted = Object.entries(entries).sort(([a], [b]) => Number(a.match(SLIDE_PATH)?.[1]) - Number(b.match(SLIDE_PATH)?.[1]));
  return {
    text: sorted.map(([name, xml]) => {
      const body = paragraphs(xml, SLIDE_NS);
      return body ? `Slide ${name.match(SLIDE_PATH)?.[1]}\n${body}` : "";
    }).filter(Boolean).join("\n\n"),
    limited: skippedSlides,
  };
}

async function readPdf(data: Uint8Array) {
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ data, useWasm: false });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= Math.min(pdf.numPages, MAX_PAGES); i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const text = content.items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
      if (text) pages.push(`Page ${i}\n${text}`);
      page.cleanup();
    }
    return { text: pages.join("\n\n"), limited: pdf.numPages > MAX_PAGES };
  } finally {
    await task.destroy();
  }
}

export async function readDocument(file: File) {
  if (file.size > MAX_FILE) throw new Error("Choose a file under 20 MB.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  let result: { text: string; limited: boolean };
  if (extension === "pdf") result = await readPdf(new Uint8Array(await file.arrayBuffer()));
  else if (extension === "docx" || extension === "pptx") result = readOffice(new Uint8Array(await file.arrayBuffer()), extension === "pptx");
  else if (extension && ["txt", "md", "csv"].includes(extension)) result = { text: await file.text(), limited: false };
  else throw new Error("Choose a PDF, DOCX, PPTX, TXT, Markdown or CSV file.");
  const text = result.text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "").trim();
  if (!text) throw new Error("No readable text found. For scanned PDFs, choose a version with selectable text.");
  return { name: file.name, text: text.slice(0, MAX_TEXT), limited: result.limited || text.length > MAX_TEXT };
}
