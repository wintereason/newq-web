export type StudioExportFormat = "pdf" | "docx" | "pptx" | "html" | "md" | "txt";
export interface StudioExportImage { png: string; caption: string }
export interface StudioExportRequest { text: string; format: StudioExportFormat; images: StudioExportImage[] }

export const STUDIO_EXPORT_OPTIONS: readonly { id: StudioExportFormat; label: string }[] = [
  { id: "pdf", label: "PDF (.pdf)" },
  { id: "docx", label: "Word (.docx)" },
  { id: "pptx", label: "PowerPoint (.pptx)" },
  { id: "html", label: "Web page (.html)" },
  { id: "md", label: "Markdown (.md, text only)" },
  { id: "txt", label: "Plain text (.txt)" },
];

export const STUDIO_IMAGE_LIMIT = 4;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_EDGE = 900;

export async function prepareStudioImage(file: File): Promise<StudioExportImage> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Choose a PNG, JPEG, or WebP image.");
  if (file.size > MAX_FILE_BYTES) throw new Error("Choose an image under 10 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not prepare the picture.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const prefix = "data:image/png;base64,";
    const image = await canvas.convertToBlob({ type: "image/png" });
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the picture."));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(image);
    });
    if (!data.startsWith(prefix)) throw new Error("Could not convert the picture to PNG.");
    return { png: data.slice(prefix.length), caption: "" };
  } finally { bitmap.close(); }
}
