import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  AlertTriangle,
  ExternalLink,
  FolderOpen,
  Music,
  Trash2,
  X,
} from "lucide-react";
import type {
  DownloadedMediaItem,
  VerifiedMediaReport,
} from "../types/mediaCore.ts";
import "../styles/downloads.css";

export interface MediaViewerModalHandle {
  unloadMedia: () => void;
}

export interface MediaViewerModalProps {
  item: DownloadedMediaItem | null;
  probeReport?: VerifiedMediaReport | null;
  deleting?: boolean;
  onClose: () => void;
  onShowInFolder: (item: DownloadedMediaItem) => void;
  onOpenExternal: (item: DownloadedMediaItem) => void;
  onDelete: (item: DownloadedMediaItem) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unitIdx]}`;
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds)) return null;
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export const MediaViewerModal = forwardRef<
  MediaViewerModalHandle,
  MediaViewerModalProps
>(function MediaViewerModal(
  {
    item,
    probeReport,
    deleting = false,
    onClose,
    onShowInFolder,
    onOpenExternal,
    onDelete,
  },
  ref
) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [mediaError, setMediaError] = useState(false);

  const unloadMedia = useCallback(() => {
    const elements: Array<HTMLMediaElement | null> = [
      videoRef.current,
      audioRef.current,
    ];
    for (const el of elements) {
      if (!el) continue;
      try {
        el.pause();
        el.removeAttribute("src");
        el.load();
      } catch {
        // Ignore cleanup errors on unmounted/detached media
      }
    }
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      unloadMedia,
    }),
    [unloadMedia]
  );

  // Reset error state whenever the viewed item changes
  useEffect(() => {
    setMediaError(false);
  }, [item?.id]);

  // Sync <dialog> open/close state with native top-layer showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (item) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open or detached
        }
      }
    } else {
      unloadMedia();
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [item, unloadMedia]);

  // Handle native Esc / close events and fallback light-dismiss for runtimes without closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      unloadMedia();
      onClose();
    };

    dialog.addEventListener("close", handleClose);

    const supportsClosedBy = "closedBy" in HTMLDialogElement.prototype;
    let pressedOutside = false;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        unloadMedia();
        dialog.close();
      }
      pressedOutside = false;
    };

    if (!supportsClosedBy) {
      dialog.addEventListener("pointerdown", handlePointerDown);
      dialog.addEventListener("pointerup", handlePointerUp);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      if (!supportsClosedBy) {
        dialog.removeEventListener("pointerdown", handlePointerDown);
        dialog.removeEventListener("pointerup", handlePointerUp);
      }
    };
  }, [onClose, unloadMedia]);

  const mediaSrc = item ? convertFileSrc(item.filePath) : "";
  const thumbSrc = item?.thumbnailPath
    ? convertFileSrc(item.thumbnailPath)
    : undefined;

  const videoStream = probeReport?.streams.find((s) => s.codecType === "video");
  const resolutionLabel =
    videoStream?.width && videoStream?.height
      ? `${videoStream.width}×${videoStream.height}`
      : null;
  const durationLabel = formatDuration(probeReport?.durationSeconds);

  return (
    <dialog
      ref={dialogRef}
      className="media-viewer-dialog"
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {item && (
        <>
          <header className="media-viewer-header">
            <div className="media-viewer-title-group">
              <span className="badge">
                {item.extension.toUpperCase() || item.category.toUpperCase()}
              </span>
              <h1 id={titleId} className="media-viewer-title" title={item.fileName}>
                {item.fileName}
              </h1>
            </div>

            <button
              type="button"
              className="media-viewer-close-btn"
              onClick={() => {
                unloadMedia();
                dialogRef.current?.close();
              }}
              aria-label="Close media viewer"
              title="Close (Esc)"
              autoFocus
            >
              <X size={16} aria-hidden="true" />
            </button>
          </header>

          <div className="media-viewer-stage">
            {mediaError ? (
              <div className="media-viewer-error">
                <AlertTriangle size={34} aria-hidden="true" />
                <strong>In-app playback failed for this file</strong>
                <p>
                  This media codec or container could not be decoded by the
                  embedded player. You can still open it in your default Windows
                  application.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onOpenExternal(item)}
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Open in Windows App</span>
                </button>
              </div>
            ) : item.category === "video" ? (
              <video
                ref={videoRef}
                key={item.id}
                className="media-viewer-video"
                src={mediaSrc}
                poster={thumbSrc}
                controls
                controlsList="nodownload"
                autoPlay
                preload="metadata"
                onError={() => setMediaError(true)}
              />
            ) : item.category === "audio" ? (
              <div className="media-viewer-audio-card">
                <div className="media-viewer-audio-top">
                  <div className="media-viewer-audio-cover">
                    {thumbSrc ? (
                      <img src={thumbSrc} alt="" />
                    ) : (
                      <Music size={28} aria-hidden="true" />
                    )}
                  </div>
                  <div className="preview-audio-meta">
                    <strong title={item.fileName}>{item.fileName}</strong>
                    <span>
                      {item.extension.toUpperCase()} · {formatBytes(item.sizeBytes)}
                      {durationLabel ? ` · ${durationLabel}` : ""}
                    </span>
                  </div>
                </div>
                <audio
                  ref={audioRef}
                  key={item.id}
                  className="media-viewer-audio-el"
                  src={mediaSrc}
                  controls
                  controlsList="nodownload"
                  autoPlay
                  preload="metadata"
                  onError={() => setMediaError(true)}
                />
              </div>
            ) : item.category === "image" ? (
              <img
                key={item.id}
                className="media-viewer-image"
                src={mediaSrc}
                alt={item.fileName}
                onError={() => setMediaError(true)}
              />
            ) : (
              <div className="media-viewer-error">
                <AlertTriangle size={30} aria-hidden="true" />
                <strong>Preview unavailable</strong>
                <p>
                  This file type is not supported for in-app viewing. Open it
                  with your default Windows application.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onOpenExternal(item)}
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Open in Windows App</span>
                </button>
              </div>
            )}
          </div>

          <footer className="media-viewer-footer">
            <div className="media-viewer-meta">
              <span className="badge">{formatBytes(item.sizeBytes)}</span>
              {resolutionLabel && <span className="badge">{resolutionLabel}</span>}
              {durationLabel && <span className="badge">{durationLabel}</span>}
              {probeReport?.formatName && (
                <span className="badge">{probeReport.formatName}</span>
              )}
            </div>

            <div className="media-viewer-actions">
              <button
                type="button"
                className="btn"
                onClick={() => onShowInFolder(item)}
              >
                <FolderOpen size={14} aria-hidden="true" />
                <span>Show in Folder</span>
              </button>

              <button
                type="button"
                className="btn"
                onClick={() => onOpenExternal(item)}
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Open in Windows App</span>
              </button>

              <button
                type="button"
                className="btn btn-danger"
                disabled={deleting}
                onClick={() => onDelete(item)}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>{deleting ? "Deleting..." : "Delete"}</span>
              </button>
            </div>
          </footer>
        </>
      )}
    </dialog>
  );
});
