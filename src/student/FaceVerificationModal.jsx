import { useEffect, useRef, useState, useCallback } from "react";
import { useGeolocated } from "react-geolocated";
import { ATTENDANCE_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";

// Maximum GPS uncertainty accepted for attendance (separate from geofence distance).
const MAX_GPS_ACCURACY_METRES = 200;

function calculateDistanceMetres(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const r = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(Math.min(1, Math.max(0, a))), Math.sqrt(Math.max(0, 1 - a)));
  return r * c;
}

function formatDistanceLabel(metres) {
  if (metres == null || Number.isNaN(metres)) return null;
  return metres >= 1000 ? `${(metres / 1000).toFixed(2)} km` : `${Math.round(metres)} m`;
}

export default function FaceVerificationModal({
  isOpen,
  onClose,
  action = "checkin", // "checkin" | "checkout" | "enroll"
  onSuccess,
  username,
  companyName,
  companyLatitude,
  companyLongitude,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const [stream, setStream] = useState(null);
  const [cameraError, setCameraError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);

  // Geolocation using react-geolocated hook
  const {
    coords,
    isGeolocationAvailable,
    isGeolocationEnabled,
    positionError,
    getPosition,
  } = useGeolocated({
    positionOptions: {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10000,
    },
    watchPosition: false,
    userDecisionTimeout: null,
    suppressLocationOnMount: true, // Don't auto-fetch on mount
    isOptimisticGeolocationEnabled: false,
  });

  // Derive location status from react-geolocated states
  const locationStatus = !isGeolocationAvailable
    ? "error"
    : !isGeolocationEnabled
    ? "error"
    : positionError
    ? "error"
    : coords
    ? "ready"
    : "idle";

  const locationError = !isGeolocationAvailable
    ? "Geolocation is not supported by your browser or device."
    : !isGeolocationEnabled
    ? "Please enable location permission to mark attendance."
    : positionError
    ? positionError.code === 1
      ? "Please enable location permission to mark attendance."
      : positionError.code === 2
      ? "Location services unavailable. Please check your device GPS."
      : positionError.code === 3
      ? "GPS signal timeout. Please try again in an open area."
      : positionError.message || "Unable to acquire GPS location. Please check device settings."
    : "";

  // Stop camera tracks cleanly
  const stopTracks = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const srcStream = videoRef.current.srcObject;
      if (srcStream && typeof srcStream.getTracks === "function") {
        srcStream.getTracks().forEach((t) => t.stop());
      }
      videoRef.current.srcObject = null;
    }
    setStream(null);
    setCameraReady(false);
  }, [stream]);

  // Request & Start Live Camera Stream
  const startCamera = useCallback(async () => {
    // Don't restart if already streaming
    if (stream) return;
    
    setCameraError("");
    setError("");
    setCameraReady(false);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Live camera is not supported on this browser or device.");
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
        },
        audio: false,
      });

      setStream(mediaStream);
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setCameraError("Camera permission was denied. Please allow camera access in your browser settings to continue.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setCameraError("No camera found on this device. A functioning camera is required for attendance.");
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setCameraError("Camera is currently in use by another application. Please close other camera apps and retry.");
      } else {
        setCameraError(err.message || "Unable to access camera. A functioning camera is required for attendance.");
      }
    }
  }, [stream]);

  // Acquire Browser Geolocation Coordinates using react-geolocated
  const acquireLocation = useCallback(() => {
    if (getPosition) {
      getPosition();
    }
  }, [getPosition]);

  // Bind stream to video element whenever stream changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (stream) {
      video.srcObject = stream;
      video.muted = true;
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setCameraReady(true);
          })
          .catch((err) => {
            console.warn("Video play interrupted or rejected:", err);
          });
      }
    } else {
      video.srcObject = null;
      setCameraReady(false);
    }
  }, [stream]);

  useEffect(() => {
    if (isOpen) {
      startCamera();
      acquireLocation();
    } else {
      stopTracks();
    }
    return () => {
      stopTracks();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]); // Only trigger on isOpen change

  const handleClose = () => {
    stopTracks();
    onClose();
  };

  const hasCompanyLocation =
    typeof companyLatitude === "number" &&
    typeof companyLongitude === "number" &&
    Number.isFinite(companyLatitude) &&
    Number.isFinite(companyLongitude);
  const distanceMetres =
    coords && hasCompanyLocation
      ? calculateDistanceMetres(companyLatitude, companyLongitude, coords.latitude, coords.longitude)
      : null;
  const distanceLabel = formatDistanceLabel(distanceMetres);

  // Capture Live Video Frame and Submit for Verification with GPS Geofencing
  const handleCaptureAndVerify = async () => {
    if (!videoRef.current || !canvasRef.current || !cameraReady) {
      setError("Please wait for the live camera to initialize.");
      return;
    }

    if (!coords || locationStatus !== "ready") {
      setError(locationError || "GPS location is required for attendance verification. Please ensure location is enabled and click Retry Location.");
      return;
    }

    if (coords.accuracy > MAX_GPS_ACCURACY_METRES) {
      const distanceNote =
        distanceMetres != null && distanceMetres > 50
          ? `You are ${distanceLabel} away from ${companyName || "the company location"}. `
          : "";
      setError(
        `${distanceNote}Your GPS accuracy is insufficient (±${Math.round(coords.accuracy)}m). Accuracy up to 200 metres is accepted. Please move to an open area and retry.`
      );
      return;
    }

    if (distanceMetres != null && distanceMetres > 50.0) {
      setError(
        `You are ${distanceLabel} away from ${companyName || "the company location"}. Please move within 50m to mark attendance.`
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error("Unable to capture frame from live camera."));
          },
          "image/jpeg",
          0.95
        );
      });

      const formData = new FormData();
      formData.append("file", blob, "live_frame.jpg");
      formData.append("latitude", coords.latitude.toString());
      formData.append("longitude", coords.longitude.toString());
      formData.append("accuracy", coords.accuracy.toString());

      let endpoint;
      if (action === "checkout") {
        endpoint = ATTENDANCE_ENDPOINTS.CHECKOUT_FACE;
      } else {
        endpoint = ATTENDANCE_ENDPOINTS.CHECKIN_FACE;
      }

      // Append coordinates as query params for full interoperability
      const url = new URL(endpoint, window.location.origin);
      url.searchParams.set("latitude", coords.latitude.toString());
      url.searchParams.set("longitude", coords.longitude.toString());
      url.searchParams.set("accuracy", coords.accuracy.toString());

      const baseHeaders = apiHeaders();
      const headers = {};
      for (const [k, v] of Object.entries(baseHeaders)) {
        if (k.toLowerCase() !== "content-type") {
          headers[k] = v;
        }
      }
      headers["X-Latitude"] = coords.latitude.toString();
      headers["X-Longitude"] = coords.longitude.toString();
      headers["X-Accuracy"] = coords.accuracy.toString();

      const res = await fetch(url.toString(), {
        method: "POST",
        headers,
        body: formData,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 400 && data.message && data.message.includes("6 hours")) {
          throw new Error(data.message);
        }
        if (res.status === 400) {
          throw new Error(data.message || "Attendance location verification failed. Please check GPS accuracy and retry.");
        }
        if (res.status === 401) {
          throw new Error("Identity verification failed. Please position your face clearly in the frame and retry.");
        }
        if (res.status === 403) {
          throw new Error(data.message || "You are outside the permitted 50-metre attendance area.");
        }
        if (res.status === 404) {
          throw new Error(data.message || "Biometric face template is not registered. Please contact your administrator.");
        }
        if (res.status === 409) {
          throw new Error(data.message || (action === "checkout" ? "You have already checked out today." : "Attendance has already been recorded today."));
        }
        if (res.status === 422) {
          throw new Error(data.message || "Please ensure your face is fully visible with only one person in view.");
        }
        if (res.status === 503) {
          throw new Error("Attendance verification service is temporarily unavailable. Please notify your administrator.");
        }
        throw new Error(data.message || `Verification error (${res.status}). Please try again.`);
      }

      stopTracks();
      if (onSuccess) {
        onSuccess(data);
      }
      onClose();
    } catch (err) {
      setError(err.message || "Attendance verification failed. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const actionTitle = action === "checkout" ? "Check Out" : "Check In";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-2xl transition max-h-[94vh] flex flex-col justify-between overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-xl font-bold text-slate-900">{actionTitle}</h3>
            <p className="text-xs text-slate-500 sm:text-sm">
              Position your face inside the guide to verify attendance within 50m geofence
            </p>
          </div>
          <button
            onClick={handleClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Location & Camera Viewport */}
        <div className="mt-5 space-y-4">
          {/* GPS Location Status Banner */}
          {locationStatus === "idle" && (
            <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-800">
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
              <span>Ready to acquire GPS location... Click the button below to start.</span>
            </div>
          )}

          {locationStatus === "acquiring" && !coords && (
            <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-800">
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
              <span>Acquiring GPS location... Please ensure device location is enabled.</span>
            </div>
          )}

          {locationStatus === "ready" && coords && (
            <div className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
              coords.accuracy > MAX_GPS_ACCURACY_METRES || (distanceMetres != null && distanceMetres > 50)
                ? "border-amber-200 bg-amber-50/80 text-amber-900"
                : "border-emerald-200 bg-emerald-50/70 text-emerald-800"
            }`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`h-2 w-2 rounded-full animate-pulse ${
                  coords.accuracy > MAX_GPS_ACCURACY_METRES || (distanceMetres != null && distanceMetres > 50)
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}></span>
                {distanceMetres != null && distanceMetres > 50 ? (
                  <span>
                    <span className="font-semibold">
                      You are {distanceLabel} away from {companyName || "the company location"}
                    </span>{" "}
                    (±{Math.round(coords.accuracy)}m GPS)
                  </span>
                ) : coords.accuracy > MAX_GPS_ACCURACY_METRES ? (
                  <span>
                    <span className="font-semibold">Weak GPS signal (±{Math.round(coords.accuracy)}m):</span>{" "}
                    Enable Precise Location or move to an open area for accurate check-in.
                  </span>
                ) : (
                  <span>
                    <span className="font-semibold">GPS Acquired:</span>{" "}
                    {distanceLabel
                      ? `Within 50m (${distanceLabel} away, ±${Math.round(coords.accuracy)}m)`
                      : `Location ready (±${Math.round(coords.accuracy)}m)`}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={acquireLocation}
                className={`shrink-0 text-[11px] font-bold underline ${
                  coords.accuracy > MAX_GPS_ACCURACY_METRES || (distanceMetres != null && distanceMetres > 50)
                    ? "text-amber-800 hover:text-amber-950"
                    : "text-emerald-700 hover:text-emerald-900"
                }`}
              >
                Refresh GPS
              </button>
            </div>
          )}

          {locationStatus === "error" && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <div className="flex items-center gap-2">
                <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span className="font-medium">{locationError || "Location access required for 50m geofence verification."}</span>
              </div>
              <button
                type="button"
                onClick={acquireLocation}
                className="rounded-lg bg-rose-700 px-3 py-1 text-xs font-bold text-white transition hover:bg-rose-800"
              >
                Retry Location
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {cameraError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
              <p className="font-semibold">{cameraError}</p>
              <button
                type="button"
                onClick={startCamera}
                className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-amber-800"
              >
                Retry Camera
              </button>
            </div>
          )}

          <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-black aspect-[4/3] w-full flex items-center justify-center shadow-inner max-h-[58vh]">
            {/* Live Video Element - always mounted to prevent srcObject detachment */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => {
                if (videoRef.current) {
                  videoRef.current
                    .play()
                    .catch(() => {})
                    .finally(() => setCameraReady(true));
                }
              }}
              onCanPlay={() => setCameraReady(true)}
              className={`h-full w-full object-cover transition-opacity duration-300 ${
                stream ? "opacity-100" : "opacity-0"
              }`}
              style={{ transform: "scaleX(-1)" }}
            />

            {/* Placeholder state when stream is not yet active */}
            {!stream && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-400 space-y-2">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-slate-400">
                  <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </div>
                <p className="text-sm font-medium">Starting camera preview...</p>
                <p className="text-xs text-slate-500">
                  Allow camera permissions in your browser to verify attendance.
                </p>
              </div>
            )}

            {/* Face Alignment Reticle Overlay */}
            {stream && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <div className="h-56 w-44 sm:h-64 sm:w-52 rounded-full border-2 border-dashed border-emerald-400/80 shadow-[0_0_15px_rgba(52,211,153,0.3)] transition-all duration-300" />
                <span className="mt-4 rounded-full bg-slate-900/80 px-4 py-1.5 text-xs font-semibold text-white shadow-md backdrop-blur">
                  Look directly at the camera
                </span>
              </div>
            )}
          </div>

          <canvas ref={canvasRef} style={{ display: "none" }} />

          {/* Controls */}
          <div className="flex items-center justify-between gap-3 pt-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleCaptureAndVerify}
              disabled={loading || !cameraReady || locationStatus === "acquiring"}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-7 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loading ? (
                <>
                  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Verifying...
                </>
              ) : (
                actionTitle
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
