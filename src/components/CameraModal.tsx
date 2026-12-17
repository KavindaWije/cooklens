"use client";

// Live camera (laptop webcam, or a phone over HTTPS). Lets the user take
// several photos in a row; each one is handed to onCapture straight away.
// Phones on plain http (e.g. http://192.168.x.x:3000) can't use a live camera,
// so PhotoCapture uses the phone's own camera app there instead.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CameraIcon, CheckIcon, SwitchCameraIcon, XIcon } from "./icons.tsx";

export function canUseLiveCamera(): boolean {
  return typeof window !== "undefined" && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
}

export function CameraModal({ onCapture, onClose }: { onCapture: (file: File) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [taken, setTaken] = useState(0);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    setReady(false);
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const video = videoRef.current;
        if (video) {
          video.srcObject = s;
          video.play().then(() => setReady(true)).catch(() => setReady(true));
        }
      })
      .catch((e: unknown) => {
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Camera permission was blocked. Allow camera access in your browser settings, or use Upload instead."
            : "No camera found. Use Upload to choose a photo instead.",
        );
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  function shoot() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" }));
        setTaken((n) => n + 1);
        setFlash(true);
        setTimeout(() => setFlash(false), 180);
      },
      "image/jpeg",
      0.92,
    );
  }

  // Rendered on <body> so no parent (e.g. the sticky side panel) can sit on top of it.
  return createPortal(
    <div className="camera-modal" role="dialog" aria-modal="true" aria-label="Take a photo">
      <div className="camera-stage">
        <video ref={videoRef} playsInline muted className={facing === "user" ? "mirror" : ""} />
        {flash && <div className="camera-flash" />}
        {!ready && !error && <p className="camera-msg">Starting camera…</p>}
        {error && <p className="camera-msg">{error}</p>}
        <div className="camera-frame" aria-hidden />
      </div>

      <div className="camera-bar">
        <button className="icon-btn ghost-light" onClick={onClose} aria-label="Close camera">
          <XIcon />
        </button>
        <button className="shutter" onClick={shoot} disabled={!ready || !!error} aria-label="Take photo">
          <CameraIcon size={26} />
        </button>
        <button
          className="icon-btn ghost-light"
          onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
          aria-label="Switch camera"
        >
          <SwitchCameraIcon />
        </button>
      </div>
      {taken > 0 && (
        <button className="camera-done" onClick={onClose}>
          <CheckIcon size={18} /> Done · {taken} photo{taken > 1 ? "s" : ""}
        </button>
      )}
    </div>,
    document.body,
  );
}
