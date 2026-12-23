import { useCallback, useEffect, useRef, useState } from "react";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";

const FRAME_COUNT = 20;
const FRAME_INTERVAL_MS = 220;
const MAX_FRAME_WIDTH = 1280;
const JPEG_QUALITY = 0.88;

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

function getErrorMessage(payload, fallback) {
  return payload?.message || payload?.detail || payload?.error || fallback;
}

function removeJsonContentType(headers) {
  return Object.fromEntries(
    Object.entries(headers || {}).filter(([key]) => key.toLowerCase() !== "content-type")
  );
}

export default function GuidedFaceEnrollmentModal({
  isOpen,
  onClose,
  student,
  companyId,
  onSuccess,
  forceReenroll = false,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const closeTimerRef = useRef(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [captureCount, setCaptureCount] = useState(0);
  const [stage, setStage] = useState("starting"); // starting | ready | capturing | uploading | success | error
  const [errorMessage, setErrorMessage] = useState("");

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (!isOpen) return undefined;

    let cancelled = false;
    const start = async () => {
      setStage("starting");
      setCameraError("");
      setErrorMessage("");
      setCaptureCount(0);

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is unavailable. Use a supported browser on HTTPS or localhost.");
        }

        const mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });

        if (cancelled) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = mediaStream;
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (error) {
        if (cancelled) return;
        const message = error?.name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access in your browser and try again."
          : error?.name === "NotFoundError"
            ? "No camera was found on this device."
            : error?.message || "Unable to start the camera.";
        setCameraError(message);
        setStage("error");
      }
    };

    start();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  const captureFrame = useCallback(() => new Promise((resolve, reject) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      reject(new Error("The camera is not ready yet. Please wait for the preview."));
      return;
    }

    const sourceWidth = video.videoWidth || 640;
    const sourceHeight = video.videoHeight || 480;
    const scale = Math.min(1, MAX_FRAME_WIDTH / sourceWidth);
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      reject(new Error("Could not initialize the image capture canvas."));
      return;
    }

    // The webcam preview is mirrored for the user; capture the original unmirrored frame.
    context.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          reject(new Error("A camera frame could not be captured. Please retry."));
          return;
        }
        if (blob.size > 2 * 1024 * 1024) {
          reject(new Error("A captured image exceeded the 2 MB server limit. Reduce camera resolution and retry."));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      JPEG_QUALITY
    );
  }), []);

  const submitBurst = useCallback(async () => {
    if (busyRef.current || !cameraReady || !companyId || !student?.id) return;
    busyRef.current = true;
    setErrorMessage("");
    setCaptureCount(0);
    setStage("capturing");

    try {
      const frames = [];
      for (let index = 0; index < FRAME_COUNT; index += 1) {
        // Space captures across several seconds so natural small movements produce distinct frames.
        if (index > 0) await wait(FRAME_INTERVAL_MS);
        const blob = await captureFrame();
        frames.push(blob);
        if (mountedRef.current) setCaptureCount(frames.length);
      }

      if (frames.length < 8) {
        throw new Error("Not enough frames were captured. Keep your face visible and retry.");
      }

      setStage("uploading");
      const formData = new FormData();
      frames.forEach((blob, index) => {
        formData.append("images", blob, `biometric-frame-${String(index + 1).padStart(2, "0")}.jpg`);
      });

      const headers = removeJsonContentType(apiHeaders());
      const isUpdate = Boolean(forceReenroll);
      const url = isUpdate
        ? ADMIN_ENDPOINTS.STUDENT_UPDATE_BIOMETRIC(companyId, student.id)
        : ADMIN_ENDPOINTS.STUDENT_ENROLL_FACE_SESSION(companyId, student.id);

      const response = await fetch(url, {
        method: isUpdate ? "PUT" : "POST",
        headers,
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(getErrorMessage(
          payload,
          `Biometric ${isUpdate ? "update" : "enrollment"} failed (HTTP ${response.status}).`
        ));
      }

      setStage("success");
      stopCamera();
      if (onSuccess) onSuccess(payload);
      closeTimerRef.current = window.setTimeout(() => onClose?.(), 1300);
    } catch (error) {
      const message = error?.message || "Biometric burst capture failed. Please try again.";
      setErrorMessage(message);
      setStage("ready");
      busyRef.current = false;
    }
  }, [cameraReady, companyId, student, captureFrame, forceReenroll, onSuccess, onClose, stopCamera]);

  const handleClose = () => {
    if (busyRef.current) return;
    stopCamera();
    onClose?.();
  };

  if (!isOpen) return null;

  const progressPercent = Math.round((captureCount / FRAME_COUNT) * 100);
  const isBusy = stage === "capturing" || stage === "uploading";
  const studentName = student?.fullName || student?.name || "Student";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="burst-biometric-title"
        className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">
              {forceReenroll ? "Biometric replacement" : "Biometric registration"}
            </p>
            <h2 id="burst-biometric-title" className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              {forceReenroll ? "Update face biometric" : "Add face biometric"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {studentName}{student?.studentCode || student?.id ? ` · ID ${student.studentCode || student.id}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            aria-label="Close biometric enrollment"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ✕
          </button>
        </header>

        <div className="px-5 py-5 sm:px-6 sm:py-6">
          <div className="overflow-hidden rounded-xl bg-slate-950">
            <div className="relative aspect-[4/3] w-full">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => {
                  const video = videoRef.current;
                  if (video) video.play().then(() => {
                    setCameraReady(true);
                    setStage((current) => current === "starting" ? "ready" : current);
                  }).catch(() => undefined);
                }}
                onPlaying={() => {
                  setCameraReady(true);
                  setStage((current) => current === "starting" ? "ready" : current);
                }}
                className="h-full w-full object-cover"
                style={{ transform: "scaleX(-1)" }}
              />
              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                  <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span className="text-sm">Starting camera…</span>
                </div>
              )}
              {stage === "success" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-600/90 px-5 text-center text-white">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-3xl font-bold text-emerald-600">✓</span>
                  <p className="mt-4 text-xl font-bold">{forceReenroll ? "Biometric updated" : "Registration complete"}</p>
                  <p className="mt-1 text-sm text-emerald-50">Your face data was submitted successfully.</p>
                </div>
              )}
              {isBusy && (
                <div className="absolute inset-x-0 bottom-0 bg-slate-950/80 px-4 py-3 text-white">
                  <div className="mb-2 flex items-center justify-between text-xs font-medium">
                    <span>{stage === "capturing" ? "Capturing face frames…" : "Submitting secure biometric data…"}</span>
                    <span>{stage === "capturing" ? `${captureCount}/${FRAME_COUNT}` : "Please wait"}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                      style={{ width: `${stage === "capturing" ? progressPercent : 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
          <canvas ref={canvasRef} className="hidden" />

          {cameraError ? (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
              {cameraError}
            </div>
          ) : (
            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">1</span>
                <p className="text-sm font-semibold text-slate-800">Position your face in the camera</p>
              </div>
              <p className="ml-9 mt-1 text-sm leading-5 text-slate-600">
                Keep only the student in the frame, look toward the camera, and slowly move your head a little left and right while the burst is captured. Keep the lighting bright and your face unobstructed.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">20 automatic frames</span>
                <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">About 5 seconds</span>
                <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">No five-pose steps</span>
              </div>
            </div>
          )}

          {errorMessage && (
            <div role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
              {errorMessage}
            </div>
          )}

          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={handleClose}
              disabled={isBusy}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitBurst}
              disabled={!cameraReady || isBusy || stage === "success" || !companyId || !student?.id}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {stage === "capturing" ? `Capturing ${captureCount}/${FRAME_COUNT}…`
                : stage === "uploading" ? "Registering biometric…"
                  : stage === "success" ? "Completed"
                    : forceReenroll ? "Capture & Update" : "Capture & Register"}
            </button>
          </div>
          <p className="mt-3 text-center text-[11px] leading-4 text-slate-400">
            The camera captures 20 JPEG frames and sends them as repeated <code>images</code> fields. The server validates the frames and stores only accepted biometric descriptors.
          </p>
        </div>
      </section>
    </div>
  );
}
