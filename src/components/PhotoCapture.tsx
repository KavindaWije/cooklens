"use client";

import { useRef, useState } from "react";
import { resizeImage } from "@/lib/image.ts";
import type { DetectedIngredient } from "@/lib/types.ts";
import { CameraModal, canUseLiveCamera } from "./CameraModal.tsx";
import { CameraIcon, CheckIcon, ImageIcon, XIcon } from "./icons.tsx";

const MAX_PHOTOS = 6;

type Photo = { id: number; url: string; status: "scanning" | "done" | "error"; found: number; message?: string };

type Props = {
  onFound: (items: DetectedIngredient[]) => void;
  onBusyChange: (busy: boolean) => void;
};

let nextId = 1;

export function PhotoCapture({ onFound, onBusyChange }: Props) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const active = useRef(0);

  const update = (id: number, patch: Partial<Photo>) =>
    setPhotos((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  async function scan(file: File) {
    if (!file.type.startsWith("image/") && file.type !== "") return;
    const id = nextId++;
    const photo: Photo = { id, url: "", status: "scanning", found: 0 };
    setPhotos((list) => [...list, photo].slice(-MAX_PHOTOS));
    active.current++;
    onBusyChange(true);
    try {
      const { base64, mimeType, previewUrl } = await resizeImage(file).catch(() => {
        throw new Error("Couldn't open this image. Try a JPEG or PNG photo.");
      });
      update(id, { url: previewUrl });
      const res = await fetch("/api/detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64, mimeType }),
      });
      const data = (await res.json().catch(() => ({}))) as { ingredients?: DetectedIngredient[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Couldn't read this photo.");
      const items = data.ingredients ?? [];
      onFound(items);
      update(id, {
        status: items.length ? "done" : "error",
        found: items.length,
        message: items.length ? undefined : "No food found",
      });
    } catch (e) {
      update(id, { status: "error", message: e instanceof Error ? e.message : "Failed" });
    } finally {
      active.current--;
      if (active.current === 0) onBusyChange(false);
    }
  }

  function scanFiles(files: FileList | File[] | null | undefined) {
    if (!files) return;
    Array.from(files).slice(0, MAX_PHOTOS).forEach(scan);
  }

  function takePhoto() {
    // Phones/tablets: open the device's camera app (works on http too, best quality).
    // Laptops/desktops: show a live webcam view.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (!touch && canUseLiveCamera()) setCameraOpen(true);
    else cameraInput.current?.click();
  }

  const scanning = photos.some((p) => p.status === "scanning");
  const lastError = [...photos].reverse().find((p) => p.status === "error")?.message;

  return (
    <div
      className={`dropzone${dragging ? " dragging" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        scanFiles(e.dataTransfer.files);
      }}
    >
      <div className="dropzone-actions">
        <button className="btn btn-accent" onClick={takePhoto}>
          <CameraIcon /> Take photo
        </button>
        <button className="btn btn-soft" onClick={() => galleryInput.current?.click()}>
          <ImageIcon /> Upload
        </button>
      </div>
      <p className="dropzone-hint">
        {scanning ? (
          <span className="scanning-text">Scanning your food…</span>
        ) : (
          <>
            Snap your fridge, pantry or groceries. You can add several photos.
            <span className="desktop-only"> Or drag photos here.</span>
          </>
        )}
      </p>

      {photos.length > 0 && (
        <ul className="thumbs">
          {photos.map((p) => (
            <li key={p.id} className={`thumb ${p.status}`} title={p.message}>
              {p.url ? <img src={p.url} alt="" /> : <div className="thumb-blank" />}
              <span className="thumb-badge">
                {p.status === "scanning" && <span className="spinner" />}
                {p.status === "done" && (
                  <>
                    <CheckIcon size={12} /> {p.found}
                  </>
                )}
                {p.status === "error" && "!"}
              </span>
              {p.status !== "scanning" && (
                <button
                  className="thumb-remove"
                  aria-label="Remove photo"
                  onClick={() => setPhotos((l) => l.filter((x) => x.id !== p.id))}
                >
                  <XIcon size={12} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {lastError && !scanning && <p className="dropzone-error">{lastError}</p>}

      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          scanFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={galleryInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          scanFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {cameraOpen && <CameraModal onCapture={scan} onClose={() => setCameraOpen(false)} />}
    </div>
  );
}
