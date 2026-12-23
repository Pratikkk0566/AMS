import { useEffect, useRef, useState, useCallback } from "react";
import { ADMIN_ENDPOINTS } from "../common/apiEndpoints";
import apiHeaders from "../common/apiHeader";
import { getFaceLandmarker, estimateHeadPose } from "../utils/headPoseEstimator";

/**
 * 5 Stages of Automated Head Pose Enrollment:
 *  Step 1: STRAIGHT (Face distance & centering)
 *  Step 2: RIGHT (Turn head to the right)
 *  Step 3: UP (Tilt head up)
 *  Step 4: DOWN (Tilt head down)
 *  Step 5: LEFT (Turn head to the left)
 *  Completion: Commit to backend & finalize
 */
export const ENROLLMENT_STEPS = [
  {
    step: 1,
    key: "STRAIGHT",
    title: "Position your face in the circle",
    instruction: "Center your face in the circle and hold still.",
    targetText: "Look straight ahead",
  },
  {
    step: 2,
    key: "RIGHT",
    title: "Turn your head to the right",
    instruction: "Slowly turn your head to your right.",
    targetText: "Turn head right",
  },
  {
    step: 3,
    key: "UP",
    title: "Tilt your head up",
    instruction: "Gently tilt your head upward.",
    targetText: "Tilt head up",
  },
  {
    step: 4,
    key: "DOWN",
    title: "Tilt your head down",
    instruction: "Gently tilt your head downward.",
    targetText: "Tilt head down",
  },
  {
    step: 5,
    key: "LEFT",
    title: "Turn your head to the left",
    instruction: "Slowly turn your head to your left.",
    targetText: "Turn head left",
  },
];

const HOLD_DURATION_MS = 550; // Required hold time in ms (500 - 600 ms)

export default function AutoFaceEnrollmentModal({
  isOpen,
  onClose,
  student,
  companyId,
  onSuccess,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const animFrameRef = useRef(null);

  // Stream & Camera state
  const [stream, setStream] = useState(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");

  // Automated State Machine State
  const [currentStepIndex, setCurrentStepIndex] = useState(0); // 0 to 4
  const [stepStatus, setStepStatus] = useState([false, false, false, false, false]);
  const [liveFeedback, setLiveFeedback] = useState("Initializing face tracking...");
  const [stabilityProgress, setStabilityProgress] = useState(0); // 0 to 100%
  const [isHoldingValidPose, setIsHoldingValidPose] = useState(false);

  // Submitting / Result state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Refs for tracking across animation frames without re-triggering effects
  const holdStartTimeRef = useRef(null);
  const capturedBlobsRef = useRef({
    STRAIGHT: null,
    RIGHT: null,
    UP: null,
    DOWN: null,
    LEFT: null,
  });
  const isCapturingRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const currentStepIndexRef = useRef(0);
  currentStepIndexRef.current = currentStepIndex;

  // Stop camera tracks cleanly
  const stopTracks = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const src = videoRef.current.srcObject;
      if (src && typeof src.getTracks === "function") {
        src.getTracks().forEach((t) => t.stop());
      }
      videoRef.current.srcObject = null;
    }
    setStream(null);
    setCameraReady(false);
  }, []);

  // Capture frame as JPEG Blob from video
  const captureFrameBlob = useCallback(() => {
    return new Promise((resolve, reject) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) {
        return reject(new Error("Video or canvas ref not ready."));
      }

      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, w, h);

      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0) resolve(blob);
          else reject(new Error("Unable to capture frame snapshot."));
        },
        "image/jpeg",
        0.95
      );
    });
  }, []);

  // Commit final enrollment to Java backend
  const commitFinalEnrollment = useCallback(
    async (straightBlob) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setErrorMessage("");

      try {
        const formData = new FormData();
        formData.append("file", straightBlob, "enrolled_face.jpg");

        const baseHeaders = apiHeaders();
        const headers = {};
        for (const [k, v] of Object.entries(baseHeaders)) {
          if (k.toLowerCase() !== "content-type") {
            headers[k] = v;
          }
        }

        const url = ADMIN_ENDPOINTS.STUDENT_ENROLL_FACE(companyId, student.id);
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: formData,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.message || `Face registration failed (${res.status}).`);
        }

        setIsCompleted(true);
        setStepStatus([true, true, true, true, true]);
        stopTracks();

        if (onSuccess) {
          onSuccess(data);
        }

        // Auto close after brief success celebration
        setTimeout(() => {
          onClose();
        }, 1800);
      } catch (err) {
        setErrorMessage(err.message || "Failed to commit biometric registration.");
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [companyId, student, stopTracks, onSuccess, onClose]
  );

  // Automated Step Progression upon stable hold
  const handleStepAchieved = useCallback(
    async (stepIdx) => {
      if (isCapturingRef.current || isSubmittingRef.current) return;
      isCapturingRef.current = true;

      try {
        const currentStepConfig = ENROLLMENT_STEPS[stepIdx];
        const blob = await captureFrameBlob();

        // Store captured blob
        capturedBlobsRef.current[currentStepConfig.key] = blob;

        // Mark step status
        setStepStatus((prev) => {
          const next = [...prev];
          next[stepIdx] = true;
          return next;
        });

        holdStartTimeRef.current = null;
        setStabilityProgress(0);
        setIsHoldingValidPose(false);

        // If completed step 5 (all 5 steps captured), commit enrollment
        if (stepIdx === ENROLLMENT_STEPS.length - 1) {
          const straightBlob = capturedBlobsRef.current.STRAIGHT || blob;
          await commitFinalEnrollment(straightBlob);
        } else {
          // Advance to next step
          setCurrentStepIndex(stepIdx + 1);
          setLiveFeedback("Pose captured! Get ready for next pose...");
          setTimeout(() => {
            isCapturingRef.current = false;
          }, 400);
        }
      } catch (err) {
        console.error("Frame capture error:", err);
        isCapturingRef.current = false;
      }
    },
    [captureFrameBlob, commitFinalEnrollment]
  );

  // Bind stream to video element whenever stream changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (stream) {
      video.srcObject = stream;
      video.muted = true;
      video.setAttribute("playsinline", "true");
      video.setAttribute("autoplay", "true");

      const playVideo = async () => {
        try {
          await video.play();
          setCameraReady(true);
        } catch (err) {
          console.warn("Video playback deferred/interrupted:", err);
        }
      };

      playVideo();
    } else {
      video.srcObject = null;
      setCameraReady(false);
    }
  }, [stream]);

  // Continuous frame evaluation loop
  const processVideoFrame = useCallback(() => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;

    if (!video || !landmarker || video.readyState < 2 || isCapturingRef.current || isSubmittingRef.current || isCompleted) {
      animFrameRef.current = requestAnimationFrame(processVideoFrame);
      return;
    }

    const now = performance.now();
    const poseResult = estimateHeadPose(landmarker, video, now);

    const stepIdx = currentStepIndexRef.current;
    const currentStepConfig = ENROLLMENT_STEPS[stepIdx];

    let isValid = false;
    let feedback = "";

    if (!poseResult.hasFace) {
      feedback = "No face detected. Please position your face inside the circle.";
      isValid = false;
    } else if (poseResult.multipleFaces) {
      feedback = "Multiple faces detected. Only the student being enrolled should be visible.";
      isValid = false;
    } else {
      const { yaw, pitch, areaRatio, centerX, centerY } = poseResult;

      // Evaluation based on current step:
      switch (currentStepConfig.key) {
        case "STRAIGHT":
          // Area check (30% - 55% area ratio of face relative to frame)
          if (areaRatio < 0.08) {
            feedback = "Move closer to the camera";
          } else if (areaRatio > 0.45) {
            feedback = "Move further away";
          } else if (centerX < 0.35 || centerX > 0.65 || centerY < 0.30 || centerY > 0.70) {
            feedback = "Center your face in the circle";
          } else if (Math.abs(yaw) > 10 || Math.abs(pitch) > 10) {
            feedback = "Look straight ahead with eyes level";
          } else {
            isValid = true;
            feedback = "Perfect. Hold still.";
          }
          break;

        case "RIGHT":
          // Looking to user's right: in mirrored selfie video, user turns right -> yaw > +12 deg
          if (yaw < 10) {
            feedback = "Turn your head to the right";
          } else if (yaw > 45) {
            feedback = "Too far, turn back slightly toward center";
          } else {
            isValid = true;
            feedback = "Holding right pose... Hold still.";
          }
          break;

        case "UP":
          // Tilting head up -> pitch < -8 deg (or pitch > +8 depending on coordinate frame)
          if (pitch > -8) {
            feedback = "Tilt your head up";
          } else if (pitch < -35) {
            feedback = "Too high, lower head slightly";
          } else {
            isValid = true;
            feedback = "Holding upward tilt... Hold still.";
          }
          break;

        case "DOWN":
          // Tilting head down -> pitch > +8 deg
          if (pitch < 8) {
            feedback = "Tilt your head down";
          } else if (pitch > 35) {
            feedback = "Too low, raise head slightly";
          } else {
            isValid = true;
            feedback = "Holding downward tilt... Hold still.";
          }
          break;

        case "LEFT":
          // Looking to user's left: yaw < -10 deg
          if (yaw > -10) {
            feedback = "Turn your head to the left";
          } else if (yaw < -45) {
            feedback = "Too far, turn back slightly toward center";
          } else {
            isValid = true;
            feedback = "Holding left pose... Hold still.";
          }
          break;

        default:
          isValid = false;
      }
    }

    setLiveFeedback(feedback);
    setIsHoldingValidPose(isValid);

    // Stability Hold Timer
    if (isValid) {
      if (!holdStartTimeRef.current) {
        holdStartTimeRef.current = now;
      }
      const elapsed = now - holdStartTimeRef.current;
      const progress = Math.min(100, Math.round((elapsed / HOLD_DURATION_MS) * 100));
      setStabilityProgress(progress);

      if (elapsed >= HOLD_DURATION_MS) {
        // Hold succeeded! Auto capture
        handleStepAchieved(stepIdx);
      }
    } else {
      // Broken pose resets stability timer immediately
      holdStartTimeRef.current = null;
      setStabilityProgress(0);
    }

    animFrameRef.current = requestAnimationFrame(processVideoFrame);
  }, [handleStepAchieved, isCompleted]);

  // Initialize camera
  const startCamera = useCallback(async () => {
    setCameraError("");
    setCameraReady(false);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Live camera is not supported on this browser or device.");
      }

      const userStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          facingMode: "user",
        },
        audio: false,
      });

      setStream(userStream);
    } catch (err) {
      console.error("Camera access error:", err);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setCameraError("Camera permission denied. Please allow camera access in browser settings.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setCameraError("No camera found on this device.");
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setCameraError("Camera is in use by another application. Please close other camera apps.");
      } else {
        setCameraError(err.message || "Unable to access live webcam feed.");
      }
    }
  }, []);

  // Initialize computer vision tracker in background without blocking camera
  const initTracker = useCallback(async () => {
    setLiveFeedback("Loading computer vision tracking...");
    try {
      const landmarker = await getFaceLandmarker();
      landmarkerRef.current = landmarker;
      setLiveFeedback("Center your face in the circle");
      if (!animFrameRef.current) {
        animFrameRef.current = requestAnimationFrame(processVideoFrame);
      }
    } catch (err) {
      console.error("Tracker init error:", err);
      setLiveFeedback("Vision tracker error. Check connection or reload.");
    }
  }, [processVideoFrame]);

  // Lifecycle when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setCurrentStepIndex(0);
      setStepStatus([false, false, false, false, false]);
      setStabilityProgress(0);
      setIsHoldingValidPose(false);
      setIsSubmitting(false);
      setIsCompleted(false);
      setErrorMessage("");
      holdStartTimeRef.current = null;
      isCapturingRef.current = false;
      isSubmittingRef.current = false;
      capturedBlobsRef.current = { STRAIGHT: null, RIGHT: null, UP: null, DOWN: null, LEFT: null };

      // 1. Immediately request camera stream so preview is live right away
      startCamera();
      // 2. Concurrently initialize vision models
      initTracker();
    } else {
      stopTracks();
    }

    return () => {
      stopTracks();
    };
  }, [isOpen]);

  if (!isOpen || !student) return null;

  // Visual calculations for dynamic progress ring
  const ringRadius = 152;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference - (stabilityProgress / 100) * circumference;

  const currentStep = ENROLLMENT_STEPS[currentStepIndex] || ENROLLMENT_STEPS[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Automated Face Enrollment</h2>
            <p className="text-xs text-slate-500">
              Enrolling <span className="font-semibold text-slate-800">{student.fullName}</span> (ID: {student.studentCode || student.id})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {/* Camera Viewport with Radial Stability Ring */}
        <div className="mt-5 flex flex-col items-center">
          <div className="relative flex h-80 w-80 items-center justify-center">
            {/* SVG Dynamic Progress Ring */}
            <svg className="absolute inset-0 h-full w-full -rotate-90 transform" viewBox="0 0 320 320">
              {/* Background Track */}
              <circle
                cx="160"
                cy="160"
                r={ringRadius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="6"
              />
              {/* Active Progress Ring */}
              <circle
                cx="160"
                cy="160"
                r={ringRadius}
                fill="none"
                stroke={isHoldingValidPose ? "#10b981" : "#94a3b8"}
                strokeWidth="7"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                style={{ transition: "stroke-dashoffset 80ms ease, stroke 150ms ease" }}
              />
            </svg>

            {/* Circular Video Viewport */}
            <div className="relative h-72 w-72 overflow-hidden rounded-full border-4 border-white bg-slate-900 shadow-inner flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={(e) => {
                  e.target.play().catch((err) => console.warn("play onLoadedMetadata err:", err));
                }}
                className="h-full w-full object-cover"
                style={{ transform: "scaleX(-1)" }}
              />

              {/* Centering Reticle (Subtle positioning guide) */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`h-48 w-48 rounded-full border-2 border-dashed transition-colors duration-200 ${
                    isHoldingValidPose ? "border-emerald-400/80 bg-emerald-500/5" : "border-slate-300/40"
                  }`}
                />
              </div>

              {/* Success Overlay on Complete */}
              {isCompleted && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-600/90 text-white">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-emerald-600 shadow-lg text-2xl font-bold">
                    ✓
                  </div>
                  <p className="mt-3 text-sm font-bold">Enrollment Complete!</p>
                </div>
              )}
            </div>
          </div>

          {/* Hidden Canvas for Frame Capture */}
          <canvas ref={canvasRef} className="hidden" />

          {/* Live Instruction Text Below Camera */}
          <div className="mt-5 text-center min-h-[56px] flex flex-col items-center justify-center">
            {cameraError ? (
              <p className="text-xs font-semibold text-rose-600">{cameraError}</p>
            ) : isCompleted ? (
              <p className="text-sm font-bold text-emerald-700">Perfect. Your face enrollment is complete.</p>
            ) : isSubmitting ? (
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                Registering biometric template securely in backend...
              </div>
            ) : (
              <>
                <p className="text-sm font-bold text-slate-800">{currentStep.title}</p>
                <p
                  className={`mt-1 text-xs font-medium transition-colors ${
                    isHoldingValidPose ? "text-emerald-700 font-semibold" : "text-slate-500"
                  }`}
                >
                  {liveFeedback}
                </p>
              </>
            )}
          </div>

          {/* 5-Step Visual Progress Indicator */}
          <div className="mt-4 flex w-full max-w-md items-center justify-between border-t border-slate-100 pt-4">
            {ENROLLMENT_STEPS.map((s, idx) => {
              const isPast = stepStatus[idx];
              const isCurr = idx === currentStepIndex && !isCompleted;
              return (
                <div key={s.key} className="flex flex-col items-center gap-1.5 flex-1">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all ${
                      isPast
                        ? "bg-emerald-600 text-white"
                        : isCurr
                        ? "bg-blue-600 text-white ring-4 ring-blue-100"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {isPast ? "✓" : s.step}
                  </div>
                  <span
                    className={`text-[10px] font-medium text-center ${
                      isPast ? "text-emerald-700 font-semibold" : isCurr ? "text-blue-700 font-semibold" : "text-slate-400"
                    }`}
                  >
                    {s.key}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Error Message if Submission Fails */}
          {errorMessage && (
            <div className="mt-3 w-full rounded-xl border border-rose-200 bg-rose-50 p-3 text-center text-xs font-medium text-rose-800">
              {errorMessage}
            </div>
          )}
        </div>

        {/* Footer Note */}
        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400">
          <span>Hands-free automatic capture active</span>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg px-3 py-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
