/**
 * Face Geometry, Coordinate Mapping, Smoothing & HUD Rendering Utilities
 *
 * Provides:
 *  - Standard MediaPipe FaceMesh landmark indices for key facial features:
 *    Eyes, Eyebrows, Nose, Mouth, and Jawline/Face Contour.
 *  - Exact coordinate transform mapping normalized coordinates to container space
 *    accounting for native video resolution, container dimensions, object-fit (cover/contain),
 *    and horizontal mirroring (scaleX(-1)).
 *  - Exponential Moving Average (EMA) BoundingBoxSmoother to eliminate jitter.
 *  - Intelligent real-time pose evaluation with multi-tier status and feedback.
 *  - Canvas-based biometric HUD rendering with dynamic color coding, corner brackets,
 *    and status badges.
 */

// 1. Landmark Indices for 468/478-point MediaPipe Face Mesh
export const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10
];

export const LEFT_EYE = [
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33
];

export const RIGHT_EYE = [
  263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 263
];

export const LEFT_EYEBROW = [70, 63, 105, 66, 107];
export const RIGHT_EYEBROW = [300, 293, 334, 296, 336];

export const NOSE_BRIDGE = [168, 6, 197, 195, 5, 4, 1];
export const NOSE_BOTTOM = [98, 97, 2, 326, 327];

export const LIPS_OUTER = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 61
];

export const KEY_POINTS = {
  noseTip: 1,
  chin: 152,
  glabella: 10,
  leftPupil: 468,
  rightPupil: 473,
  leftMouth: 61,
  rightMouth: 291,
};

// 2. Viewport Coordinate Mapping
export function calculateVideoViewportTransform({
  videoWidth,
  videoHeight,
  containerWidth,
  containerHeight,
  objectFit = "cover",
  mirrored = true,
}) {
  if (!videoWidth || !videoHeight || !containerWidth || !containerHeight) {
    return null;
  }

  const scale =
    objectFit === "cover"
      ? Math.max(containerWidth / videoWidth, containerHeight / videoHeight)
      : Math.min(containerWidth / videoWidth, containerHeight / videoHeight);

  const renderedW = videoWidth * scale;
  const renderedH = videoHeight * scale;
  const offsetX = (containerWidth - renderedW) / 2;
  const offsetY = (containerHeight - renderedH) / 2;

  return {
    scale,
    renderedW,
    renderedH,
    offsetX,
    offsetY,
    containerWidth,
    containerHeight,
    mirrored,
    mapPoint: (nx, ny) => {
      const rawX = nx * renderedW + offsetX;
      const rawY = ny * renderedH + offsetY;
      const displayX = mirrored ? containerWidth - rawX : rawX;
      return { x: displayX, y: rawY };
    },
    mapRect: (minX, maxX, minY, maxY) => {
      const rawLeft = minX * renderedW + offsetX;
      const rawRight = maxX * renderedW + offsetX;
      const displayLeft = mirrored ? containerWidth - rawRight : rawLeft;
      const displayWidth = (maxX - minX) * renderedW;
      const displayTop = minY * renderedH + offsetY;
      const displayHeight = (maxY - minY) * renderedH;
      return {
        x: displayLeft,
        y: displayTop,
        width: displayWidth,
        height: displayHeight,
      };
    },
  };
}

// 3. Temporal Bounding Box Smoother
export class BoundingBoxSmoother {
  constructor(alpha = 0.38, maxGraceFrames = 6) {
    this.alpha = alpha;
    this.current = null;
    this.missedFrames = 0;
    this.maxGraceFrames = maxGraceFrames;
  }

  update(rawBox) {
    if (!rawBox) {
      this.missedFrames++;
      if (this.missedFrames > this.maxGraceFrames) {
        this.current = null;
        return null;
      }
      if (this.current) {
        const opacity = Math.max(0, 1 - this.missedFrames / this.maxGraceFrames);
        return { ...this.current, opacity, isDecaying: true };
      }
      return null;
    }

    this.missedFrames = 0;
    if (!this.current) {
      this.current = { ...rawBox, opacity: 1, isDecaying: false };
      return this.current;
    }

    this.current = {
      x: this.alpha * rawBox.x + (1 - this.alpha) * this.current.x,
      y: this.alpha * rawBox.y + (1 - this.alpha) * this.current.y,
      width: this.alpha * rawBox.width + (1 - this.alpha) * this.current.width,
      height: this.alpha * rawBox.height + (1 - this.alpha) * this.current.height,
      opacity: 1,
      isDecaying: false,
    };
    return this.current;
  }

  reset() {
    this.current = null;
    this.missedFrames = 0;
  }
}

// 3.5 Precision Circular Guide Framing Thresholds & Calculations
export const PRECISION_FRAMING_THRESHOLDS = {
  // Guide dimensions relative to circular preview container
  guideWidthRatio: 0.56,
  guideHeightRatio: 0.74,
  guideCenterX: 0.50,
  guideCenterY: 0.50,

  // Calibrated normalized face boundaries relative to circular container
  minFaceHeightRatio: 0.46,
  maxFaceHeightRatio: 0.68,
  minFaceWidthRatio: 0.32,
  maxFaceWidthRatio: 0.52,

  // Minimum clearance from face oval to container circular boundary
  minCircleMargin: 0.05,

  // Centering tolerances
  maxCenterOffsetX: 0.07,
  maxCenterOffsetY: 0.08,

  // Max lateral head roll in degrees
  maxRollDegrees: 12,

  // Hysteresis relaxation margins (when already aligned)
  hysteresis: {
    heightTolerance: 0.02,
    widthTolerance: 0.02,
    centerTolerance: 0.015,
    rollTolerance: 2.0,
    marginTolerance: 0.01,
  },
};

/**
 * Calculate precision face framing and distance metrics relative to the circular camera guide.
 * Accounts for native camera resolution, object-fit: cover cropping, mirrored display,
 * and circular clipping bounds.
 */
export function calculateCircularGuideFraming({
  landmarks,
  transform,
  options = {},
}) {
  if (!landmarks || landmarks.length < 468 || !transform) {
    return {
      hasFace: false,
      distanceState: "UNKNOWN",
      feedback: "Move your face into the circle",
      isCentered: false,
      isOptimalDistance: false,
      isComfortablyFramed: false,
      minCircleMargin: 0,
      faceWidth: 0,
      faceHeight: 0,
      centerX: 0.5,
      centerY: 0.5,
      occupancyWidth: 0,
      occupancyHeight: 0,
      occupancyArea: 0,
    };
  }

  const containerW = transform.containerWidth;
  const containerH = transform.containerHeight;
  if (!containerW || !containerH) return null;

  const config = { ...PRECISION_FRAMING_THRESHOLDS, ...options };
  const { guideWidthRatio, guideHeightRatio, guideCenterX, guideCenterY } = config;

  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  let maxRadialDist = 0;
  let maxGuideDist = 0;

  const guideSemiW = guideWidthRatio / 2;
  const guideSemiH = guideHeightRatio / 2;

  for (const idx of FACE_OVAL) {
    const p = landmarks[idx];
    if (!p) continue;
    const pt = transform.mapPoint(p.x, p.y);
    const nx = pt.x / containerW;
    const ny = pt.y / containerH;

    if (nx < minX) minX = nx;
    if (nx > maxX) maxX = nx;
    if (ny < minY) minY = ny;
    if (ny > maxY) maxY = ny;

    const dx = nx - guideCenterX;
    const dy = ny - guideCenterY;
    const radial = Math.hypot(dx, dy);
    if (radial > maxRadialDist) maxRadialDist = radial;

    const guideQ = Math.hypot(dx / guideSemiW, dy / guideSemiH);
    if (guideQ > maxGuideDist) maxGuideDist = guideQ;
  }

  const faceWidth = Math.max(0, maxX - minX);
  const faceHeight = Math.max(0, maxY - minY);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  // Occupancy relative to guide oval
  const occupancyWidth = faceWidth / guideWidthRatio;
  const occupancyHeight = faceHeight / guideHeightRatio;
  const occupancyArea = (faceWidth * faceHeight) / (guideWidthRatio * guideHeightRatio);

  // Clearance margins (circle radius = 0.50 in normalized container space)
  const minCircleMargin = Math.max(0, 0.50 - maxRadialDist);

  // Feature clearances
  const foreheadMargin = minY;
  const chinMargin = 1.0 - maxY;
  const leftCheekMargin = minX;
  const rightCheekMargin = 1.0 - maxX;

  // Distance state classification (with optional hysteresis if prevAligned is true)
  const isPrevAligned = Boolean(options.prevAligned);
  const hMin = isPrevAligned
    ? config.minFaceHeightRatio - config.hysteresis.heightTolerance
    : config.minFaceHeightRatio;
  const hMax = isPrevAligned
    ? config.maxFaceHeightRatio + config.hysteresis.heightTolerance
    : config.maxFaceHeightRatio;
  const wMin = isPrevAligned
    ? config.minFaceWidthRatio - config.hysteresis.widthTolerance
    : config.minFaceWidthRatio;
  const wMax = isPrevAligned
    ? config.maxFaceWidthRatio + config.hysteresis.widthTolerance
    : config.maxFaceWidthRatio;
  const marginMin = isPrevAligned
    ? config.minCircleMargin - config.hysteresis.marginTolerance
    : config.minCircleMargin;

  let distanceState = "OPTIMAL";
  if (faceHeight < hMin || faceWidth < wMin) {
    distanceState = "TOO_FAR";
  } else if (faceHeight > hMax || faceWidth > wMax || minCircleMargin < marginMin) {
    distanceState = "TOO_CLOSE";
  }

  // Centering classification (with hysteresis)
  const cTolX = isPrevAligned
    ? config.maxCenterOffsetX + config.hysteresis.centerTolerance
    : config.maxCenterOffsetX;
  const cTolY = isPrevAligned
    ? config.maxCenterOffsetY + config.hysteresis.centerTolerance
    : config.maxCenterOffsetY;

  const isCenteredX = Math.abs(centerX - guideCenterX) <= cTolX;
  const isCenteredY = Math.abs(centerY - guideCenterY) <= cTolY;
  const isCentered = isCenteredX && isCenteredY;

  // Comfortable framing: forehead, chin, and both cheeks comfortably visible inside container
  const isComfortablyFramed =
    foreheadMargin >= 0.08 &&
    chinMargin >= 0.08 &&
    leftCheekMargin >= 0.10 &&
    rightCheekMargin >= 0.10 &&
    minCircleMargin >= 0.04;

  const isOptimalDistance = distanceState === "OPTIMAL";

  return {
    hasFace: true,
    faceWidth,
    faceHeight,
    centerX,
    centerY,
    occupancyWidth,
    occupancyHeight,
    occupancyArea,
    minCircleMargin,
    maxRadialDist,
    maxGuideDist,
    foreheadMargin,
    chinMargin,
    leftCheekMargin,
    rightCheekMargin,
    distanceState, // "TOO_FAR" | "OPTIMAL" | "TOO_CLOSE"
    isCentered,
    isCenteredX,
    isCenteredY,
    isOptimalDistance,
    isComfortablyFramed,
    boundingBox: { minX, maxX, minY, maxY, width: faceWidth, height: faceHeight },
  };
}

/**
 * Precision temporal smoother for circular guide framing metrics.
 */
export class PrecisionFramingSmoother {
  constructor(alpha = 0.35, maxGraceFrames = 4) {
    this.alpha = alpha;
    this.current = null;
    this.missedFrames = 0;
    this.maxGraceFrames = maxGraceFrames;
  }

  update(rawFraming) {
    if (!rawFraming || !rawFraming.hasFace) {
      this.missedFrames++;
      if (this.missedFrames > this.maxGraceFrames) {
        this.current = null;
      }
      return null;
    }

    this.missedFrames = 0;
    if (!this.current) {
      this.current = { ...rawFraming };
      return this.current;
    }

    const a = this.alpha;
    const invA = 1 - a;
    this.current = {
      ...rawFraming,
      faceWidth: a * rawFraming.faceWidth + invA * this.current.faceWidth,
      faceHeight: a * rawFraming.faceHeight + invA * this.current.faceHeight,
      centerX: a * rawFraming.centerX + invA * this.current.centerX,
      centerY: a * rawFraming.centerY + invA * this.current.centerY,
      occupancyWidth: a * rawFraming.occupancyWidth + invA * this.current.occupancyWidth,
      occupancyHeight: a * rawFraming.occupancyHeight + invA * this.current.occupancyHeight,
      minCircleMargin: a * rawFraming.minCircleMargin + invA * this.current.minCircleMargin,
    };
    return this.current;
  }

  reset() {
    this.current = null;
    this.missedFrames = 0;
  }
}

// 4. Intelligent Pose Requirement Evaluation
export function evaluatePoseRequirement(poseKey, metrics, options = {}) {
  if (!metrics || !metrics.hasFace) {
    return {
      isValid: false,
      status: "SEARCHING",
      feedback: "Position your face clearly in the frame",
      color: "#3b82f6", // Blue
      stabilityEligible: false,
    };
  }

  if (metrics.multipleFaces) {
    return {
      isValid: false,
      status: "INVALID",
      feedback: "Multiple faces detected — only 1 person allowed",
      color: "#ef4444", // Red
      stabilityEligible: false,
    };
  }

  const framing = options.framing || metrics.framing;
  const prevAligned = Boolean(options.prevAligned);
  const { yaw = 0, pitch = 0, roll = 0 } = metrics;

  // 1. Viewport-aware precision framing checks
  if (framing && framing.hasFace) {
    if (!framing.isCentered) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Center your face in the circle",
        color: "#eab308",
        stabilityEligible: false,
        distanceState: framing.distanceState,
      };
    }

    if (framing.distanceState === "TOO_FAR") {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move closer",
        color: "#eab308",
        stabilityEligible: false,
        distanceState: "TOO_FAR",
      };
    }

    if (framing.distanceState === "TOO_CLOSE" || !framing.isComfortablyFramed) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move further away",
        color: "#eab308",
        stabilityEligible: false,
        distanceState: "TOO_CLOSE",
      };
    }

    const maxRoll = prevAligned
      ? PRECISION_FRAMING_THRESHOLDS.maxRollDegrees + PRECISION_FRAMING_THRESHOLDS.hysteresis.rollTolerance
      : PRECISION_FRAMING_THRESHOLDS.maxRollDegrees;

    if (Math.abs(metrics.roll || 0) > maxRoll) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Keep your head level",
        color: "#eab308",
        stabilityEligible: false,
      };
    }
  } else {
    // 2. Legacy fallback checks (when raw metrics without viewport framing are passed)
    const { areaRatio, centerX, centerY, roll } = metrics;

    if (areaRatio < 0.07) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move closer to the camera",
        color: "#eab308", // Yellow
        stabilityEligible: false,
      };
    }

    if (areaRatio > 0.45) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move farther from the camera",
        color: "#eab308", // Yellow
        stabilityEligible: false,
      };
    }

    if (centerX < 0.30) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move slightly to your right",
        color: "#eab308",
        stabilityEligible: false,
      };
    }
    if (centerX > 0.70) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move slightly to your left",
        color: "#eab308",
        stabilityEligible: false,
      };
    }
    if (centerY < 0.26) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move slightly downward",
        color: "#eab308",
        stabilityEligible: false,
      };
    }
    if (centerY > 0.74) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Move slightly upward",
        color: "#eab308",
        stabilityEligible: false,
      };
    }

    if (Math.abs(roll || 0) > 18) {
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Keep your head level (avoid tilting sideways)",
        color: "#eab308",
        stabilityEligible: false,
      };
    }
  }

  // Five Guided Pose Evaluations
  switch (poseKey) {
    case "STRAIGHT": {
      const yawOk = Math.abs(yaw) <= 12;
      const pitchOk = Math.abs(pitch) <= 14;
      if (yawOk && pitchOk) {
        return {
          isValid: true,
          status: "ALIGNED",
          feedback: "Face aligned — hold still",
          color: "#10b981", // Green
          stabilityEligible: true,
        };
      }
      if (!yawOk) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Look directly straight ahead at the camera",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      return {
        isValid: false,
        status: "ADJUSTMENT_NEEDED",
        feedback: "Keep your head level and look forward",
        color: "#eab308",
        stabilityEligible: false,
      };
    }

    case "RIGHT": {
      // User turns head to their right (yaw >= 12 and <= 45)
      if (yaw < 12) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Turn your head to the right",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (yaw > 45) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Turned too far — rotate back slightly toward center",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (Math.abs(pitch) > 18) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Keep your head level while turning right",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      return {
        isValid: true,
        status: "ALIGNED",
        feedback: "Right pose aligned — hold still",
        color: "#10b981",
        stabilityEligible: true,
      };
    }

    case "LEFT": {
      // User turns head to their left (yaw <= -12 and >= -45)
      if (yaw > -12) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Turn your head to the left",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (yaw < -45) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Turned too far — rotate back slightly toward center",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (Math.abs(pitch) > 18) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Keep your head level while turning left",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      return {
        isValid: true,
        status: "ALIGNED",
        feedback: "Left pose aligned — hold still",
        color: "#10b981",
        stabilityEligible: true,
      };
    }

    case "UP": {
      // User tilts head up (pitch <= -8 and >= -35)
      if (pitch > -8) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Tilt your head slightly upward",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (pitch < -35) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Tilted too high — lower head slightly",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (Math.abs(yaw) > 18) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Look straight while tilting up",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      return {
        isValid: true,
        status: "ALIGNED",
        feedback: "Upward pose aligned — hold still",
        color: "#10b981",
        stabilityEligible: true,
      };
    }

    case "DOWN": {
      // User tilts head down (pitch >= 8 and <= 35)
      if (pitch < 8) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Tilt your head slightly downward",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (pitch > 35) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Tilted too low — raise head slightly",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      if (Math.abs(yaw) > 18) {
        return {
          isValid: false,
          status: "ADJUSTMENT_NEEDED",
          feedback: "Look straight while tilting down",
          color: "#eab308",
          stabilityEligible: false,
        };
      }
      return {
        isValid: true,
        status: "ALIGNED",
        feedback: "Downward pose aligned — hold still",
        color: "#10b981",
        stabilityEligible: true,
      };
    }

    default:
      return {
        isValid: false,
        status: "SEARCHING",
        feedback: "Follow the on-screen instructions",
        color: "#3b82f6",
        stabilityEligible: false,
      };
  }
}

// 5. Canvas Biometric HUD Rendering
export function renderFaceTrackingOverlay(
  canvas,
  {
    box,
    landmarks,
    transform,
    status = "SEARCHING",
    color = "#3b82f6",
    poseKey = "STRAIGHT",
    feedback = "",
    stabilityProgress = 0,
  }
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // If no box or box is completely gone, nothing to draw
  if (!box || (box.opacity !== undefined && box.opacity <= 0)) {
    return;
  }

  const opacity = box.opacity !== undefined ? box.opacity : 1;
  ctx.save();
  ctx.globalAlpha = opacity;

  // 1. Draw Facial Landmarks if available and transform is valid
  if (landmarks && landmarks.length > 0 && transform) {
    const drawContour = (indices, strokeColor, lineWidth = 1.2, isClosed = false) => {
      if (!indices || indices.length < 2) return;
      ctx.beginPath();
      const first = transform.mapPoint(landmarks[indices[0]].x, landmarks[indices[0]].y);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < indices.length; i++) {
        const pt = transform.mapPoint(landmarks[indices[i]].x, landmarks[indices[i]].y);
        ctx.lineTo(pt.x, pt.y);
      }
      if (isClosed) ctx.closePath();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    // Semi-transparent contour lines matching current color state
    const meshColor =
      color === "#10b981"
        ? "rgba(16, 185, 129, 0.40)"
        : color === "#eab308"
        ? "rgba(234, 179, 8, 0.40)"
        : color === "#ef4444"
        ? "rgba(239, 68, 68, 0.40)"
        : "rgba(59, 130, 246, 0.40)";

    drawContour(FACE_OVAL, meshColor, 1.2, true);
    drawContour(LEFT_EYE, meshColor, 1.2, true);
    drawContour(RIGHT_EYE, meshColor, 1.2, true);
    drawContour(LEFT_EYEBROW, meshColor, 1.2, false);
    drawContour(RIGHT_EYEBROW, meshColor, 1.2, false);
    drawContour(NOSE_BRIDGE, meshColor, 1.2, false);
    drawContour(NOSE_BOTTOM, meshColor, 1.2, false);
    drawContour(LIPS_OUTER, meshColor, 1.2, true);

    // Draw key anchor dots with soft glow
    const keyIndices = [
      KEY_POINTS.noseTip,
      KEY_POINTS.chin,
      KEY_POINTS.glabella,
      KEY_POINTS.leftPupil,
      KEY_POINTS.rightPupil,
      KEY_POINTS.leftMouth,
      KEY_POINTS.rightMouth,
    ];

    ctx.fillStyle = color;
    for (const idx of keyIndices) {
      if (landmarks[idx]) {
        const pt = transform.mapPoint(landmarks[idx].x, landmarks[idx].y);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Draw Dynamic Smoothed Bounding Box
  const { x, y, width: bw, height: bh } = box;
  const radius = 12;
  const bracketLen = Math.min(26, Math.min(bw, bh) * 0.22);

  // Subtle translucent background tint inside face box
  ctx.fillStyle =
    color === "#10b981"
      ? "rgba(16, 185, 129, 0.05)"
      : color === "#eab308"
      ? "rgba(234, 179, 8, 0.05)"
      : "rgba(59, 130, 246, 0.05)";
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, radius);
    ctx.fill();
  }

  // Main bounding box outline (thin subtle stroke)
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = opacity * 0.55;
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, radius);
    ctx.stroke();
  } else {
    ctx.strokeRect(x, y, bw, bh);
  }

  // High-tech Biometric Corner Brackets (solid, thicker accent corners)
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";

  // Top-Left Corner
  ctx.beginPath();
  ctx.moveTo(x, y + bracketLen);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.lineTo(x + bracketLen, y);
  ctx.stroke();

  // Top-Right Corner
  ctx.beginPath();
  ctx.moveTo(x + bw - bracketLen, y);
  ctx.lineTo(x + bw - radius, y);
  ctx.quadraticCurveTo(x + bw, y, x + bw, y + radius);
  ctx.lineTo(x + bw, y + bracketLen);
  ctx.stroke();

  // Bottom-Right Corner
  ctx.beginPath();
  ctx.moveTo(x + bw, y + bh - bracketLen);
  ctx.lineTo(x + bw, y + bh - radius);
  ctx.quadraticCurveTo(x + bw, y + bh, x + bw - radius, y + bh);
  ctx.lineTo(x + bw - bracketLen, y + bh);
  ctx.stroke();

  // Bottom-Left Corner
  ctx.beginPath();
  ctx.moveTo(x + bracketLen, y + bh);
  ctx.lineTo(x + radius, y + bh);
  ctx.quadraticCurveTo(x, y + bh, x, y + bh - radius);
  ctx.lineTo(x, y + bh - bracketLen);
  ctx.stroke();

  // 3. Floating Status Badge on top of bounding box
  const badgeText =
    status === "ALIGNED" && stabilityProgress > 0
      ? `Holding: ${stabilityProgress}%`
      : feedback || poseKey;

  ctx.font = "bold 11px system-ui, -apple-system, sans-serif";
  const textMetrics = ctx.measureText(badgeText);
  const badgeW = Math.max(76, textMetrics.width + 24);
  const badgeH = 24;
  const badgeX = x + (bw - badgeW) / 2;
  const badgeY = Math.max(8, y - badgeH - 8);

  // Badge background pill
  ctx.fillStyle = "rgba(15, 23, 42, 0.90)"; // Slate 900
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 12);
    ctx.fill();
  } else {
    ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
  }

  // Badge border
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 12);
    ctx.stroke();
  }

  // Badge indicator dot
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(badgeX + 11, badgeY + badgeH / 2, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Badge label text
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, badgeX + 20, badgeY + badgeH / 2 + 0.5);

  ctx.restore();
}

// 6. Eye Tracking & Basic Gaze Estimation
export function estimateEyeGaze(landmarks) {
  if (!landmarks || landmarks.length < 468) {
    return {
      hasEyes: false,
      eyesVisible: false,
      isLookingAtCamera: false,
      gazeDirection: "UNKNOWN",
      confidence: 0,
      leftEye: null,
      rightEye: null,
      gazeOffset: { x: 0, y: 0 },
    };
  }

  // Left Eye (subject's left eye)
  // Outer corner: 33, Inner corner: 133
  // Top eyelid: 159, Bottom eyelid: 145
  // Pupil/iris: 468 (or geometric midpoint)
  const lOuter = landmarks[33];
  const lInner = landmarks[133];
  const lTop = landmarks[159];
  const lBottom = landmarks[145];
  const lPupil = landmarks[468] || {
    x: (lOuter.x + lInner.x) / 2,
    y: (lTop.y + lBottom.y) / 2,
    z: 0,
  };

  const lWidth = Math.hypot(lInner.x - lOuter.x, lInner.y - lOuter.y) || 0.001;
  const lHeight = Math.hypot(lBottom.x - lTop.x, lBottom.y - lTop.y) || 0.001;
  const lEar = lHeight / lWidth;
  const lCenter = { x: (lOuter.x + lInner.x) / 2, y: (lTop.y + lBottom.y) / 2 };

  // Normalized pupil offset from eye center [-1, +1]
  const lGazeX = (lPupil.x - lCenter.x) / (lWidth * 0.45);
  const lGazeY = (lPupil.y - lCenter.y) / (lHeight * 0.45);

  // Right Eye (subject's right eye)
  // Outer corner: 263, Inner corner: 362
  // Top eyelid: 386, Bottom eyelid: 374
  // Pupil/iris: 473 (or geometric midpoint)
  const rOuter = landmarks[263];
  const rInner = landmarks[362];
  const rTop = landmarks[386];
  const rBottom = landmarks[374];
  const rPupil = landmarks[473] || {
    x: (rOuter.x + rInner.x) / 2,
    y: (rTop.y + rBottom.y) / 2,
    z: 0,
  };

  const rWidth = Math.hypot(rInner.x - rOuter.x, rInner.y - rOuter.y) || 0.001;
  const rHeight = Math.hypot(rBottom.x - rTop.x, rBottom.y - rTop.y) || 0.001;
  const rEar = rHeight / rWidth;
  const rCenter = { x: (rOuter.x + rInner.x) / 2, y: (rTop.y + rBottom.y) / 2 };

  const rGazeX = (rPupil.x - rCenter.x) / (rWidth * 0.45);
  const rGazeY = (rPupil.y - rCenter.y) / (rHeight * 0.45);

  // Eye openness & visibility check (EAR >= 0.12)
  const minEar = Math.min(lEar, rEar);
  const eyesVisible = lEar >= 0.12 && rEar >= 0.12;

  // Average gaze offset
  const gazeX = (lGazeX + rGazeX) / 2;
  const gazeY = (lGazeY + rGazeY) / 2;

  // Centered gaze check (looking approximately toward camera)
  const isLookingAtCamera = eyesVisible && Math.abs(gazeX) <= 0.25 && Math.abs(gazeY) <= 0.30;

  let gazeDirection = "CENTER";
  if (!isLookingAtCamera && eyesVisible) {
    if (Math.abs(gazeX) > Math.abs(gazeY)) {
      gazeDirection = gazeX > 0 ? "RIGHT" : "LEFT";
    } else {
      gazeDirection = gazeY > 0 ? "DOWN" : "UP";
    }
  }

  const confidence = Math.min(1, Math.max(0, (minEar - 0.08) / 0.18));

  return {
    hasEyes: true,
    eyesVisible,
    isLookingAtCamera,
    gazeDirection,
    gazeOffset: { x: gazeX, y: gazeY },
    confidence,
    leftEye: {
      center: lCenter,
      pupil: lPupil,
      ear: lEar,
      width: lWidth,
      height: lHeight,
      hasIris: Boolean(landmarks[468]),
    },
    rightEye: {
      center: rCenter,
      pupil: rPupil,
      ear: rEar,
      width: rWidth,
      height: rHeight,
      hasIris: Boolean(landmarks[473]),
    },
  };
}

// 7. Minimalist Circular Face & Eye Tracking Overlay Renderer
export function renderCircularFaceTrackingOverlay(
  canvas,
  {
    landmarks,
    transform,
    eyeGaze,
    isPoseAligned = false,
    framing = null,
  }
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // If no landmarks or transform, clear canvas immediately to prevent stale indicators
  if (!landmarks || landmarks.length < 468 || !transform) {
    return;
  }

  ctx.save();

  // Helper to draw a path connecting landmark points
  const drawContour = (indices, strokeStyle, lineWidth = 1.8, isClosed = true) => {
    if (!indices || indices.length < 2) return;
    ctx.beginPath();
    const first = transform.mapPoint(landmarks[indices[0]].x, landmarks[indices[0]].y);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < indices.length; i++) {
      const pt = transform.mapPoint(landmarks[indices[i]].x, landmarks[indices[i]].y);
      ctx.lineTo(pt.x, pt.y);
    }
    if (isClosed) ctx.closePath();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };

  // 1. Dynamic Face Contour derived from actual MediaPipe landmarks
  const isAdjusting = framing && (framing.distanceState === "TOO_FAR" || framing.distanceState === "TOO_CLOSE" || !framing.isCentered);
  const contourColor = isPoseAligned
    ? "rgba(16, 185, 129, 0.85)" // Emerald green when pose is aligned
    : isAdjusting
    ? "rgba(245, 158, 11, 0.80)" // Amber when adjusting distance/centering
    : "rgba(255, 255, 255, 0.70)"; // Clean subtle white when neutral

  ctx.shadowColor = isPoseAligned
    ? "rgba(16, 185, 129, 0.45)"
    : isAdjusting
    ? "rgba(245, 158, 11, 0.40)"
    : "rgba(0, 0, 0, 0.30)";
  ctx.shadowBlur = 6;
  drawContour(FACE_OVAL, contourColor, isPoseAligned ? 2.5 : 2.0, true);
  ctx.shadowBlur = 0;

  // 2. Eye Tracking - Eye Contours
  const eyeColor = isPoseAligned
    ? "rgba(16, 185, 129, 0.65)"
    : "rgba(255, 255, 255, 0.65)";
  drawContour(LEFT_EYE, eyeColor, 1.2, true);
  drawContour(RIGHT_EYE, eyeColor, 1.2, true);

  // 3. Subtle Eyelid Perimeter Tracking Points
  const leftEyeSamplePoints = [33, 133, 159, 145, 158, 153];
  const rightEyeSamplePoints = [263, 362, 386, 374, 385, 380];

  ctx.fillStyle = isPoseAligned ? "rgba(16, 185, 129, 0.75)" : "rgba(255, 255, 255, 0.75)";
  for (const idx of [...leftEyeSamplePoints, ...rightEyeSamplePoints]) {
    if (landmarks[idx]) {
      const pt = transform.mapPoint(landmarks[idx].x, landmarks[idx].y);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Iris / Pupil Tracking Points
  if (eyeGaze && eyeGaze.leftEye && eyeGaze.rightEye) {
    const lPupilPt = transform.mapPoint(eyeGaze.leftEye.pupil.x, eyeGaze.leftEye.pupil.y);
    const rPupilPt = transform.mapPoint(eyeGaze.rightEye.pupil.x, eyeGaze.rightEye.pupil.y);

    const pupilColor = eyeGaze.isLookingAtCamera
      ? "#10b981" // Emerald green when looking at camera
      : "#f59e0b"; // Amber when looking away

    ctx.shadowColor = pupilColor;
    ctx.shadowBlur = 5;
    ctx.fillStyle = pupilColor;

    // Left Pupil
    ctx.beginPath();
    ctx.arc(lPupilPt.x, lPupilPt.y, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Right Pupil
    ctx.beginPath();
    ctx.arc(rPupilPt.x, rPupilPt.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // 5. Small Visual Gaze Indicator showing whether user is looking toward camera
  if (eyeGaze && eyeGaze.eyesVisible) {
    const isDirect = eyeGaze.isLookingAtCamera;
    const badgeText = isDirect ? "Looking at camera" : "Look at camera";
    ctx.font = "bold 11px system-ui, -apple-system, sans-serif";
    const textW = ctx.measureText(badgeText).width;
    const badgeW = textW + 24;
    const badgeH = 22;
    const badgeX = (w - badgeW) / 2;
    const badgeY = 16; // Near top of circle

    // Translucent dark background pill
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 11);
      ctx.fill();
    } else {
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    }

    // Status dot (Green if looking at camera, Amber if off-center)
    ctx.fillStyle = isDirect ? "#10b981" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(badgeX + 10, badgeY + badgeH / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Text label
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, badgeX + 18, badgeY + badgeH / 2 + 0.5);
  }

  ctx.restore();
}
