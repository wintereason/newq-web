import { useRef, useState } from "react";
import { prepareStudioImage, STUDIO_IMAGE_LIMIT, type StudioExportImage } from "./export";

export function StudioImages({ images, setImages }: {
  images: StudioExportImage[]; setImages(change: (current: StudioExportImage[]) => StudioExportImage[]): void;
}) {
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(false);

  async function add(files: File[]) {
    if (active.current || !files.length) return;
    active.current = true;
    setAdding(true);
    const room = STUDIO_IMAGE_LIMIT - images.length;
    const selected = files.slice(0, room);
    const ready: StudioExportImage[] = [];
    for (const file of selected) {
      try { ready.push(await prepareStudioImage(file)); }
      catch { /* Keep the other pictures when one file cannot be decoded. */ }
    }
    setImages((current) => [...current, ...ready].slice(0, STUDIO_IMAGE_LIMIT));
    setMessage(ready.length < files.length ? "Some images could not be added. Choose up to four PNG, JPEG, or WebP files under 10 MB each." : "");
    active.current = false;
    setAdding(false);
  }

  return <section className="studio-images" aria-labelledby="studio-images-title">
    <header>
      <h2 id="studio-images-title">Images <small>Optional</small></h2>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        void add(files);
      }} />
      <button type="button" disabled={adding || images.length >= STUDIO_IMAGE_LIMIT} onClick={() => input.current?.click()}>
        {adding ? "Adding images…" : "Add images"}
      </button>
    </header>
    {!images.length && <p>Add a photo, screenshot, or diagram that supports your draft.</p>}
    {!!images.length && <ul>
      {images.map((image, index) => <li key={index}>
        <img src={"data:image/png;base64," + image.png} alt={image.caption || `Image ${index + 1}`} />
        <label>Image {index + 1} caption
          <input value={image.caption} maxLength={200} placeholder="Describe the image" onChange={(event) => {
            const caption = event.target.value;
            setImages((current) => current.map((item, position) => position === index ? { ...item, caption } : item));
          }} />
        </label>
        <button type="button" onClick={() => { setImages((current) => current.filter((_, position) => position !== index)); setMessage(""); }}
          aria-label={`Remove image ${index + 1}`}>Remove</button>
      </li>)}
    </ul>}
    {message && <p role="status">{message}</p>}
  </section>;
}
