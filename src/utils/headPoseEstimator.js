/**
 * Head Pose Estimator using MediaPipe FaceLandmarker
 *
 * Estimates:
 *  - Yaw (horizontal rotation in degrees: positive = turning right, negative = turning left)
 *  - Pitch (vertical tilt in degrees: positive = tilting down, negative = tilting up)
 *  - Roll (lateral tilt in degrees)
 *  - Face bounding box area ratio relative to camera frame
 *  - Face center (normX, normY)
 */

import { FilesetResolver, FaceLandmarker } from "@mediapipe/tasks-vision";
import { estimateEyeGaze } from "./faceGeometry.js";

let faceLandmarkerInstance = null;
let initPromise = null;

export async function getFaceLandmarker() {
  if (faceLandmarkerInstance) return faceLandmarkerInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const fileset = await FilesetResolver.forVisionTasks("/wasm");
      faceLandmarkerInstance = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "/models/face_landmarker.task",
          delegate: "GPU",
        },
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
        runningMode: "VIDEO",
        numFaces: 2, // detect if more than 1 face is in frame
      });
      return faceLandmarkerInstance;
    } catch (err) {
      console.warn("GPU delegate failed, falling back to CPU delegate:", err);
      const fileset = await FilesetResolver.forVisionTasks("/wasm");
      faceLandmarkerInstance = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "/models/face_landmarker.task",
          delegate: "CPU",
        },
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
        runningMode: "VIDEO",
        numFaces: 2,
      });
      return faceLandmarkerInstance;
    }
  })();

  return initPromise;
}

/**
 * Extracts Euler angles (yaw, pitch, roll in degrees) from a 4x4 column-major transformation matrix.
 * MediaPipe's transformation matrix maps 3D canonical face coordinates to camera coordinates.
 */
function extractEulerAnglesFromMatrix(matrix) {
  if (!matrix || matrix.length < 16) return { yaw: 0, pitch: 0, roll: 0 };

  // Column-major order:
  // R = [ m0  m4  m8
  //       m1  m5  m9
  //       m2  m6  m10 ]
  const r00 = matrix[0];
  const r10 = matrix[1];
  const r20 = matrix[2];

  const r01 = matrix[4];
  const r11 = matrix[5];
  const r21 = matrix[6];

  const r02 = matrix[8];
  const r12 = matrix[9];
  const r22 = matrix[10];

  // Pitch (around X axis), Yaw (around Y axis), Roll (around Z axis)
  // pitch: rotation around X (up/down).
  // yaw: rotation around Y (left/right).
  // roll: rotation around Z (tilt).
  let pitch, yaw, roll;

  // Sy = sqrt(r00*r00 + r10*r10)
  const sy = Math.sqrt(r00 * r00 + r10 * r10);
  const singular = sy < 1e-6;

  if (!singular) {
    pitch = Math.atan2(r21, r22);
    yaw = Math.atan2(-r20, sy);
    roll = Math.atan2(r10, r00);
  } else {
    pitch = Math.atan2(-r12, r11);
    yaw = Math.atan2(-r20, sy);
    roll = 0;
  }

  const radToDeg = 180 / Math.PI;
  // Convert from camera space matrix to user-centric mirrored webcam space:
  // Turning head right -> positive yaw (+Yaw)
  // Tilting head up -> negative pitch (-Pitch)
  return {
    pitch: -pitch * radToDeg,
    yaw: -yaw * radToDeg,
    roll: roll * radToDeg,
  };
}

/**
 * Alternative fallback estimation directly from key facial landmarks
 * (Nose tip, Eye corners, Chin, Mouth corners) if matrix is absent.
 */
function estimateAnglesFromLandmarks(landmarks) {
  if (!landmarks || landmarks.length < 468) return { yaw: 0, pitch: 0, roll: 0 };

  // Key landmark indices:
  // Nose tip: 1
  // Left eye outer: 33 (user's right in mirror / left landmark)
  // Right eye outer: 263 (user's left in mirror / right landmark)
  // Chin: 152
  // Forehead / Glabella: 10
  const nose = landmarks[1];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];
  const chin = landmarks[152];
  const forehead = landmarks[10];

  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const eyeMidY = (leftEye.y + rightEye.y) / 2;
  const eyeDist = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y) || 0.001;

  // Horizontal displacement of nose tip from eye midpoint -> Yaw
  // In user perspective / mirror view: user turning right -> nose shifts towards smaller X on sensor
  // eyeMidX - nose.x > 0 when turning right -> positive yaw (+)
  const rawYaw = (eyeMidX - nose.x) / eyeDist;
  const yaw = rawYaw * 70; // approximate calibration

  // Vertical displacement of nose tip relative to forehead-chin -> Pitch
  const faceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y) || 0.001;
  const noseYRel = (nose.y - eyeMidY) / faceHeight;
  // Normalized center is around 0.35-0.40; lower is looking up, higher is looking down
  const pitch = (noseYRel - 0.38) * 110;

  // Roll from eye tilt
  const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);

  return { yaw, pitch, roll };
}

/**
 * Estimate head pose and framing from video element at current timestamp.
 */
export function estimateHeadPose(landmarker, videoElement, timestampMs = performance.now()) {
  if (!landmarker || !videoElement || videoElement.readyState < 2) {
    return {
      hasFace: false,
      multipleFaces: false,
      faceCount: 0,
      message: "Camera not ready",
    };
  }

  const results = landmarker.detectForVideo(videoElement, timestampMs);
  const faceCount = results?.faceLandmarks?.length || 0;

  if (faceCount === 0) {
    return {
      hasFace: false,
      multipleFaces: false,
      faceCount: 0,
      message: "No face detected",
    };
  }

  if (faceCount > 1) {
    return {
      hasFace: true,
      multipleFaces: true,
      faceCount,
      message: "Multiple faces detected. Only student should be in frame.",
    };
  }

  const landmarks = results.faceLandmarks[0];

  // Calculate face bounding box & area ratio
  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  for (const p of landmarks) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  const areaRatio = width * height; // fraction of frame (0.0 to 1.0)
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  // Euler angles
  let angles;
  if (results.facialTransformationMatrixes && results.facialTransformationMatrixes[0]) {
    angles = extractEulerAnglesFromMatrix(results.facialTransformationMatrixes[0].data);
  } else {
    angles = estimateAnglesFromLandmarks(landmarks);
  }

  const eyeGaze = estimateEyeGaze(landmarks);

  return {
    hasFace: true,
    multipleFaces: false,
    faceCount: 1,
    yaw: angles.yaw,
    pitch: angles.pitch,
    roll: angles.roll,
    areaRatio,
    centerX,
    centerY,
    width,
    height,
    boundingBox: { minX, maxX, minY, maxY, width, height },
    landmarks,
    eyeGaze,
  };
}

export {
  calculateVideoViewportTransform,
  calculateCircularGuideFraming,
  PRECISION_FRAMING_THRESHOLDS,
  PrecisionFramingSmoother,
  BoundingBoxSmoother,
  evaluatePoseRequirement,
  renderFaceTrackingOverlay,
  renderCircularFaceTrackingOverlay,
  estimateEyeGaze,
  FACE_OVAL,
  LEFT_EYE,
  RIGHT_EYE,
  KEY_POINTS,
} from "./faceGeometry.js";
