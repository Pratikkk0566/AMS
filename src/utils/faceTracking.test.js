import { describe, it } from "node:test";
import assert from "node:assert";

import {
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
  LEFT_EYEBROW,
  RIGHT_EYEBROW,
  NOSE_BRIDGE,
  NOSE_BOTTOM,
  LIPS_OUTER,
  KEY_POINTS,
} from "./faceGeometry.js";

describe("AMS Guided Face Enrollment — Dynamic Face Tracking & Guidance Tests", () => {
  // 1. Coordinate Transform and Viewport Mapping
  describe("1. Dynamic Coordinate Transformation & Mirrored Alignment", () => {
    it("correctly maps coordinates in uncropped mirrored view", () => {
      const transform = calculateVideoViewportTransform({
        videoWidth: 640,
        videoHeight: 480,
        containerWidth: 640,
        containerHeight: 480,
        objectFit: "cover",
        mirrored: true,
      });

      assert.ok(transform);
      // Normalized center (0.5, 0.5) must map to (320, 240)
      const center = transform.mapPoint(0.5, 0.5);
      assert.strictEqual(center.x, 320);
      assert.strictEqual(center.y, 240);

      // Horizontal flip check: normalized sensor X = 0.25 (left on camera)
      // in mirrored view must be at containerWidth - 0.25*640 = 640 - 160 = 480
      const leftSensor = transform.mapPoint(0.25, 0.5);
      assert.strictEqual(leftSensor.x, 480);

      // Horizontal flip check: normalized sensor X = 0.75 (right on camera)
      // in mirrored view must be at containerWidth - 0.75*640 = 640 - 480 = 160
      const rightSensor = transform.mapPoint(0.75, 0.5);
      assert.strictEqual(rightSensor.x, 160);
    });

    it("correctly maps rectangular bounding box with mirrored boundaries", () => {
      const transform = calculateVideoViewportTransform({
        videoWidth: 1280,
        videoHeight: 720,
        containerWidth: 640,
        containerHeight: 480,
        objectFit: "cover",
        mirrored: true,
      });

      assert.ok(transform);
      // Face on sensor from minX=0.40 to maxX=0.60 (width = 0.20)
      const rect = transform.mapRect(0.40, 0.60, 0.25, 0.75);

      // Width in container: 0.20 * renderedW
      const expectedWidth = 0.20 * transform.renderedW;
      assert.ok(Math.abs(rect.width - expectedWidth) < 1e-4);

      // Center of box must be centered horizontally in container (x = 320)
      const boxCenterX = rect.x + rect.width / 2;
      assert.ok(Math.abs(boxCenterX - 320) < 1e-4);
    });

    it("handles extreme edge coordinates without NaN or out-of-bounds collapse", () => {
      const transform = calculateVideoViewportTransform({
        videoWidth: 640,
        videoHeight: 480,
        containerWidth: 600,
        containerHeight: 400,
        objectFit: "cover",
        mirrored: true,
      });

      const topLeft = transform.mapPoint(0, 0);
      const bottomRight = transform.mapPoint(1, 1);

      assert.ok(!isNaN(topLeft.x) && !isNaN(topLeft.y));
      assert.ok(!isNaN(bottomRight.x) && !isNaN(bottomRight.y));
    });
  });

  // 2. Temporal Smoothing & Detection Loss
  describe("2. Temporal Smoothing & Graceful Face Loss", () => {
    it("eliminates jitter using Exponential Moving Average", () => {
      const smoother = new BoundingBoxSmoother(0.40, 6);

      const frame1 = smoother.update({ x: 100, y: 100, width: 200, height: 200 });
      assert.strictEqual(frame1.x, 100);

      // Sudden jump of 20px
      const frame2 = smoother.update({ x: 120, y: 100, width: 200, height: 200 });
      // Smoothed: 0.40 * 120 + 0.60 * 100 = 48 + 60 = 108 (smoothed instead of jump to 120)
      assert.strictEqual(frame2.x, 108);

      const frame3 = smoother.update({ x: 120, y: 100, width: 200, height: 200 });
      // Smoothed: 0.40 * 120 + 0.60 * 108 = 48 + 64.8 = 112.8
      assert.ok(Math.abs(frame3.x - 112.8) < 1e-4);
    });

    it("fades box gracefully on temporary detection loss and clears completely", () => {
      const maxGrace = 5;
      const smoother = new BoundingBoxSmoother(0.5, maxGrace);

      smoother.update({ x: 150, y: 150, width: 200, height: 200 });

      // Frame lost: returns decaying box with opacity < 1
      const loss1 = smoother.update(null);
      assert.ok(loss1 !== null);
      assert.strictEqual(loss1.isDecaying, true);
      assert.ok(loss1.opacity < 1 && loss1.opacity > 0);

      // Continued loss up to maxGrace frames
      smoother.update(null);
      smoother.update(null);
      smoother.update(null);
      smoother.update(null);

      // Exceeded grace frames: completely cleared (no ghost box)
      const finalLoss = smoother.update(null);
      assert.strictEqual(finalLoss, null);
    });
  });

  // 3. Intelligent Positioning Feedback
  describe("3. Real-Time Intelligent Positioning Feedback", () => {
    const baseFace = {
      hasFace: true,
      multipleFaces: false,
      faceCount: 1,
      areaRatio: 0.22,
      centerX: 0.50,
      centerY: 0.50,
      yaw: 0,
      pitch: 0,
      roll: 0,
    };

    it("detects no face and provides prompt", () => {
      const res = evaluatePoseRequirement("STRAIGHT", { hasFace: false });
      assert.strictEqual(res.isValid, false);
      assert.strictEqual(res.status, "SEARCHING");
      assert.strictEqual(res.color, "#3b82f6");
    });

    it("detects multiple faces and triggers warning state", () => {
      const res = evaluatePoseRequirement("STRAIGHT", {
        hasFace: true,
        multipleFaces: true,
        faceCount: 2,
      });
      assert.strictEqual(res.isValid, false);
      assert.strictEqual(res.status, "INVALID");
      assert.strictEqual(res.color, "#ef4444");
      assert.ok(res.feedback.includes("Multiple faces"));
    });

    it("detects face too far away (small area ratio)", () => {
      const res = evaluatePoseRequirement("STRAIGHT", { ...baseFace, areaRatio: 0.06 });
      assert.strictEqual(res.isValid, false);
      assert.strictEqual(res.status, "ADJUSTMENT_NEEDED");
      assert.strictEqual(res.color, "#eab308");
      assert.strictEqual(res.feedback, "Move closer to the camera");
    });

    it("detects face too close (large area ratio)", () => {
      const res = evaluatePoseRequirement("STRAIGHT", { ...baseFace, areaRatio: 0.52 });
      assert.strictEqual(res.isValid, false);
      assert.strictEqual(res.status, "ADJUSTMENT_NEEDED");
      assert.strictEqual(res.feedback, "Move farther from the camera");
    });

    it("detects off-center position", () => {
      const leftOff = evaluatePoseRequirement("STRAIGHT", { ...baseFace, centerX: 0.22 });
      assert.strictEqual(leftOff.isValid, false);
      assert.strictEqual(leftOff.feedback, "Move slightly to your right");

      const rightOff = evaluatePoseRequirement("STRAIGHT", { ...baseFace, centerX: 0.78 });
      assert.strictEqual(rightOff.isValid, false);
      assert.strictEqual(rightOff.feedback, "Move slightly to your left");
    });

    it("detects excessive lateral roll", () => {
      const rolled = evaluatePoseRequirement("STRAIGHT", { ...baseFace, roll: 25 });
      assert.strictEqual(rolled.isValid, false);
      assert.ok(rolled.feedback.includes("Keep your head level"));
    });
  });

  // 4. Five-Pose Head Tracking & Threshold Verification
  describe("4. Five-Pose Head Pose Tracking & Stability", () => {
    const neutralPose = {
      hasFace: true,
      multipleFaces: false,
      faceCount: 1,
      areaRatio: 0.22,
      centerX: 0.50,
      centerY: 0.50,
      yaw: 0,
      pitch: 0,
      roll: 0,
    };

    it("validates STRAIGHT pose", () => {
      const straight = evaluatePoseRequirement("STRAIGHT", neutralPose);
      assert.strictEqual(straight.isValid, true);
      assert.strictEqual(straight.status, "ALIGNED");
      assert.strictEqual(straight.color, "#10b981");
      assert.strictEqual(straight.stabilityEligible, true);

      // Non-neutral yaw
      const nonStraight = evaluatePoseRequirement("STRAIGHT", { ...neutralPose, yaw: 18 });
      assert.strictEqual(nonStraight.isValid, false);
      assert.strictEqual(nonStraight.color, "#eab308");
    });

    it("validates RIGHT pose", () => {
      // User turning right -> yaw >= 12
      const rightAligned = evaluatePoseRequirement("RIGHT", { ...neutralPose, yaw: 20 });
      assert.strictEqual(rightAligned.isValid, true);
      assert.strictEqual(rightAligned.status, "ALIGNED");
      assert.strictEqual(rightAligned.color, "#10b981");

      // Too subtle turn
      const rightTooLittle = evaluatePoseRequirement("RIGHT", { ...neutralPose, yaw: 6 });
      assert.strictEqual(rightTooLittle.isValid, false);
      assert.strictEqual(rightTooLittle.feedback, "Turn your head to the right");

      // Excessive turn
      const rightTooFar = evaluatePoseRequirement("RIGHT", { ...neutralPose, yaw: 52 });
      assert.strictEqual(rightTooFar.isValid, false);
      assert.ok(rightTooFar.feedback.includes("Turned too far"));
    });

    it("validates LEFT pose", () => {
      // User turning left -> yaw <= -12
      const leftAligned = evaluatePoseRequirement("LEFT", { ...neutralPose, yaw: -20 });
      assert.strictEqual(leftAligned.isValid, true);
      assert.strictEqual(leftAligned.status, "ALIGNED");

      // Not enough turn
      const leftTooLittle = evaluatePoseRequirement("LEFT", { ...neutralPose, yaw: -5 });
      assert.strictEqual(leftTooLittle.isValid, false);
      assert.strictEqual(leftTooLittle.feedback, "Turn your head to the left");
    });

    it("validates UP pose", () => {
      // User tilting up -> pitch <= -8
      const upAligned = evaluatePoseRequirement("UP", { ...neutralPose, pitch: -16 });
      assert.strictEqual(upAligned.isValid, true);
      assert.strictEqual(upAligned.status, "ALIGNED");

      // Not enough tilt
      const upTooLittle = evaluatePoseRequirement("UP", { ...neutralPose, pitch: -2 });
      assert.strictEqual(upTooLittle.isValid, false);
      assert.strictEqual(upTooLittle.feedback, "Tilt your head slightly upward");
    });

    it("validates DOWN pose", () => {
      // User tilting down -> pitch >= 8
      const downAligned = evaluatePoseRequirement("DOWN", { ...neutralPose, pitch: 16 });
      assert.strictEqual(downAligned.isValid, true);
      assert.strictEqual(downAligned.status, "ALIGNED");

      // Not enough tilt
      const downTooLittle = evaluatePoseRequirement("DOWN", { ...neutralPose, pitch: 2 });
      assert.strictEqual(downTooLittle.isValid, false);
      assert.strictEqual(downTooLittle.feedback, "Tilt your head slightly downward");
    });
  });

  // 5. Canvas HUD Rendering Verification
  describe("5. Canvas Biometric HUD Rendering Pipeline", () => {
    it("renders dynamic HUD elements without throwing", () => {
      const drawnCommands = [];
      const mockCtx = {
        save: () => drawnCommands.push("save"),
        restore: () => drawnCommands.push("restore"),
        clearRect: (x, y, w, h) => drawnCommands.push(`clearRect(${x},${y},${w},${h})`),
        beginPath: () => drawnCommands.push("beginPath"),
        closePath: () => drawnCommands.push("closePath"),
        moveTo: (x, y) => drawnCommands.push(`moveTo(${x},${y})`),
        lineTo: (x, y) => drawnCommands.push(`lineTo(${x},${y})`),
        quadraticCurveTo: () => drawnCommands.push("quadraticCurveTo"),
        arc: (x, y, r) => drawnCommands.push(`arc(${x},${y},${r})`),
        roundRect: (x, y, w, h, r) => drawnCommands.push(`roundRect(${x},${y},${w},${h},${r})`),
        strokeRect: () => drawnCommands.push("strokeRect"),
        fillRect: () => drawnCommands.push("fillRect"),
        stroke: () => drawnCommands.push("stroke"),
        fill: () => drawnCommands.push("fill"),
        measureText: (txt) => ({ width: txt.length * 7 }),
        fillText: (txt, x, y) => drawnCommands.push(`fillText(${txt},${x},${y})`),
      };

      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: () => mockCtx,
      };

      const dummyLandmarks = Array.from({ length: 478 }, (_, i) => ({
        x: 0.5 + Math.sin(i) * 0.1,
        y: 0.5 + Math.cos(i) * 0.1,
        z: 0,
      }));

      const transform = calculateVideoViewportTransform({
        videoWidth: 640,
        videoHeight: 480,
        containerWidth: 640,
        containerHeight: 480,
        objectFit: "cover",
        mirrored: true,
      });

      renderFaceTrackingOverlay(mockCanvas, {
        box: { x: 200, y: 150, width: 240, height: 260, opacity: 1 },
        landmarks: dummyLandmarks,
        transform,
        status: "ALIGNED",
        color: "#10b981",
        poseKey: "STRAIGHT",
        feedback: "Face aligned — hold still",
        stabilityProgress: 85,
      });

      assert.ok(drawnCommands.includes("clearRect(0,0,640,480)"));
      assert.ok(drawnCommands.includes("save"));
      assert.ok(drawnCommands.includes("restore"));
      assert.ok(drawnCommands.some((c) => c.startsWith("roundRect(200,150,240,260")));
      assert.ok(drawnCommands.some((c) => c.includes("fillText(Holding: 85%")));
    });

    it("clears canvas cleanly when box is null", () => {
      let cleared = false;
      const mockCanvas = {
        width: 640,
        height: 480,
        getContext: () => ({
          clearRect: () => {
            cleared = true;
          },
        }),
      };

      renderFaceTrackingOverlay(mockCanvas, { box: null });
      assert.strictEqual(cleared, true);
    });
  });

  // 6. Facial Landmark Definitions
  describe("6. Facial Landmark Definitions & Integrity", () => {
    it("contains valid standard MediaPipe landmark indices for all facial features", () => {
      assert.ok(FACE_OVAL.length >= 30);
      assert.ok(LEFT_EYE.length >= 10);
      assert.ok(RIGHT_EYE.length >= 10);
      assert.ok(LEFT_EYEBROW.length >= 5);
      assert.ok(RIGHT_EYEBROW.length >= 5);
      assert.ok(NOSE_BRIDGE.length >= 5);
      assert.ok(NOSE_BOTTOM.length >= 5);
      assert.ok(LIPS_OUTER.length >= 15);
      assert.strictEqual(KEY_POINTS.noseTip, 1);
      assert.strictEqual(KEY_POINTS.chin, 152);
    });
  });

  // 7. Eye Tracking & Gaze Estimation
  describe("7. Eye Tracking & Gaze Estimation (estimateEyeGaze)", () => {
    function createMockLandmarksWithEyes({ leftPupilOffset = { x: 0, y: 0 }, rightPupilOffset = { x: 0, y: 0 }, eyeHeight = 0.06 } = {}) {
      const landmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
      // Left eye
      landmarks[33] = { x: 0.35, y: 0.40, z: 0 };
      landmarks[133] = { x: 0.45, y: 0.40, z: 0 };
      landmarks[159] = { x: 0.40, y: 0.40 - eyeHeight / 2, z: 0 };
      landmarks[145] = { x: 0.40, y: 0.40 + eyeHeight / 2, z: 0 };
      landmarks[468] = { x: 0.40 + leftPupilOffset.x, y: 0.40 + leftPupilOffset.y, z: 0 };

      // Right eye
      landmarks[263] = { x: 0.65, y: 0.40, z: 0 };
      landmarks[362] = { x: 0.55, y: 0.40, z: 0 };
      landmarks[386] = { x: 0.60, y: 0.40 - eyeHeight / 2, z: 0 };
      landmarks[374] = { x: 0.60, y: 0.40 + eyeHeight / 2, z: 0 };
      landmarks[473] = { x: 0.60 + rightPupilOffset.x, y: 0.40 + rightPupilOffset.y, z: 0 };

      return landmarks;
    }

    it("returns safe inactive object when landmarks are missing or insufficient", () => {
      const emptyRes = estimateEyeGaze(null);
      assert.strictEqual(emptyRes.hasEyes, false);
      assert.strictEqual(emptyRes.eyesVisible, false);
      assert.strictEqual(emptyRes.isLookingAtCamera, false);

      const shortRes = estimateEyeGaze([{ x: 0, y: 0 }]);
      assert.strictEqual(shortRes.hasEyes, false);
    });

    it("detects centered gaze when eyes are open and pupils are centered", () => {
      const landmarks = createMockLandmarksWithEyes({ eyeHeight: 0.06 });
      const gaze = estimateEyeGaze(landmarks);

      assert.strictEqual(gaze.hasEyes, true);
      assert.strictEqual(gaze.eyesVisible, true);
      assert.strictEqual(gaze.isLookingAtCamera, true);
      assert.strictEqual(gaze.gazeDirection, "CENTER");
      assert.ok(gaze.leftEye.center);
      assert.ok(gaze.rightEye.center);
      assert.ok(gaze.leftEye.ear > 0.2);
    });

    it("detects looking away when pupils shift off-center", () => {
      // Shift pupils strongly to the right
      const landmarks = createMockLandmarksWithEyes({
        leftPupilOffset: { x: 0.035, y: 0 },
        rightPupilOffset: { x: 0.035, y: 0 },
        eyeHeight: 0.06,
      });
      const gaze = estimateEyeGaze(landmarks);

      assert.strictEqual(gaze.hasEyes, true);
      assert.strictEqual(gaze.eyesVisible, true);
      assert.strictEqual(gaze.isLookingAtCamera, false);
      assert.strictEqual(gaze.gazeDirection, "RIGHT");
    });

    it("detects closed eyes when EAR falls below threshold", () => {
      // Very small vertical eye opening (closed eyes)
      const landmarks = createMockLandmarksWithEyes({ eyeHeight: 0.005 });
      const gaze = estimateEyeGaze(landmarks);

      assert.strictEqual(gaze.hasEyes, true);
      assert.strictEqual(gaze.eyesVisible, false);
      assert.strictEqual(gaze.isLookingAtCamera, false);
    });
  });

  // 8. Circular Face Tracking Overlay Rendering
  describe("8. Circular Dynamic Face Tracking Overlay (renderCircularFaceTrackingOverlay)", () => {
    it("renders dynamic face contour, eye outlines and pupil points without errors", () => {
      const commands = [];
      const mockCtx = {
        save: () => commands.push("save"),
        restore: () => commands.push("restore"),
        clearRect: (x, y, w, h) => commands.push(`clearRect(${x},${y},${w},${h})`),
        beginPath: () => commands.push("beginPath"),
        closePath: () => commands.push("closePath"),
        moveTo: (x, y) => commands.push(`moveTo(${x},${y})`),
        lineTo: (x, y) => commands.push(`lineTo(${x},${y})`),
        arc: (x, y, r) => commands.push(`arc(${Math.round(x)},${Math.round(y)},${r})`),
        roundRect: (x, y, w, h, r) => commands.push(`roundRect(${x},${y},${w},${h},${r})`),
        stroke: () => commands.push("stroke"),
        fill: () => commands.push("fill"),
        measureText: (txt) => ({ width: txt.length * 6 }),
        fillText: (txt, x, y) => commands.push(`fillText(${txt})`),
      };

      const mockCanvas = {
        width: 600,
        height: 600,
        getContext: () => mockCtx,
      };

      const landmarks = Array.from({ length: 478 }, (_, i) => ({
        x: 0.5 + Math.sin(i) * 0.15,
        y: 0.5 + Math.cos(i) * 0.15,
        z: 0,
      }));

      const transform = calculateVideoViewportTransform({
        videoWidth: 640,
        videoHeight: 480,
        containerWidth: 600,
        containerHeight: 600,
        objectFit: "cover",
        mirrored: true,
      });

      const eyeGaze = {
        hasEyes: true,
        eyesVisible: true,
        isLookingAtCamera: true,
        leftEye: { pupil: { x: 0.40, y: 0.40 } },
        rightEye: { pupil: { x: 0.60, y: 0.40 } },
      };

      renderCircularFaceTrackingOverlay(mockCanvas, {
        landmarks,
        transform,
        eyeGaze,
        isPoseAligned: true,
      });

      assert.ok(commands.includes("clearRect(0,0,600,600)"));
      assert.ok(commands.includes("save"));
      assert.ok(commands.includes("restore"));
      assert.ok(commands.some((c) => c.startsWith("arc(")));
      assert.ok(commands.some((c) => c.includes("fillText(Looking at camera)")));
    });

    it("clears canvas cleanly when landmarks or transform are absent", () => {
      let cleared = false;
      const mockCanvas = {
        width: 600,
        height: 600,
        getContext: () => ({
          clearRect: () => {
            cleared = true;
          },
        }),
      };

      renderCircularFaceTrackingOverlay(mockCanvas, { landmarks: null, transform: null });
      assert.strictEqual(cleared, true);
    });
  });

  // 9. Precision Circular Guide Distance & Framing Tests
  describe("9. Precision Circular Guide Distance & Framing Verification", () => {
    const mockTransform = {
      containerWidth: 600,
      containerHeight: 600,
      mapPoint: (x, y) => ({ x: x * 600, y: y * 600 }),
    };

    // Helper to generate simulated oval landmarks given center (cx, cy) and radius (rx, ry)
    const generateOvalLandmarks = (cx, cy, rx, ry) => {
      const landmarks = Array.from({ length: 478 }, () => ({ x: cx, y: cy, z: 0 }));
      FACE_OVAL.forEach((idx, i) => {
        const theta = (i / FACE_OVAL.length) * 2 * Math.PI;
        landmarks[idx] = {
          x: cx + rx * Math.cos(theta),
          y: cy + ry * Math.sin(theta),
          z: 0,
        };
      });
      return landmarks;
    };

    it("returns safe fallback when landmarks or transform are absent", () => {
      const res = calculateCircularGuideFraming({ landmarks: null, transform: null });
      assert.strictEqual(res.hasFace, false);
      assert.strictEqual(res.distanceState, "UNKNOWN");
      assert.strictEqual(res.feedback, "Move your face into the circle");
    });

    it("correctly identifies TOO_FAR when face occupies less than calibrated threshold", () => {
      // Small face: rx = 0.12 (width = 0.24), ry = 0.18 (height = 0.36) -> well under min 0.46
      const landmarks = generateOvalLandmarks(0.50, 0.50, 0.12, 0.18);
      const framing = calculateCircularGuideFraming({ landmarks, transform: mockTransform });

      assert.strictEqual(framing.hasFace, true);
      assert.strictEqual(framing.distanceState, "TOO_FAR");
      assert.strictEqual(framing.isOptimalDistance, false);
      assert.ok(framing.faceHeight < 0.46);

      const evalRes = evaluatePoseRequirement("STRAIGHT", { hasFace: true }, { framing });
      assert.strictEqual(evalRes.isValid, false);
      assert.strictEqual(evalRes.feedback, "Move closer");
      assert.strictEqual(evalRes.color, "#eab308");
    });

    it("correctly identifies TOO_CLOSE when face is oversized or approaches circular boundary", () => {
      // Large face: rx = 0.29 (width = 0.58), ry = 0.38 (height = 0.76) -> exceeds max 0.68
      const landmarks = generateOvalLandmarks(0.50, 0.50, 0.29, 0.38);
      const framing = calculateCircularGuideFraming({ landmarks, transform: mockTransform });

      assert.strictEqual(framing.hasFace, true);
      assert.strictEqual(framing.distanceState, "TOO_CLOSE");
      assert.strictEqual(framing.isOptimalDistance, false);
      assert.ok(framing.faceHeight > 0.68 || framing.minCircleMargin < 0.05);

      const evalRes = evaluatePoseRequirement("STRAIGHT", { hasFace: true }, { framing });
      assert.strictEqual(evalRes.isValid, false);
      assert.strictEqual(evalRes.feedback, "Move further away");
      assert.strictEqual(evalRes.color, "#eab308");
    });

    it("correctly identifies OPTIMAL distance and centered alignment", () => {
      // Optimal face: rx = 0.21 (width = 0.42), ry = 0.28 (height = 0.56) -> perfectly within guide
      const landmarks = generateOvalLandmarks(0.50, 0.50, 0.21, 0.28);
      const framing = calculateCircularGuideFraming({ landmarks, transform: mockTransform });

      assert.strictEqual(framing.hasFace, true);
      assert.strictEqual(framing.distanceState, "OPTIMAL");
      assert.strictEqual(framing.isOptimalDistance, true);
      assert.strictEqual(framing.isCentered, true);
      assert.strictEqual(framing.isComfortablyFramed, true);
      assert.ok(framing.minCircleMargin >= 0.05);

      const evalRes = evaluatePoseRequirement("STRAIGHT", { hasFace: true, yaw: 0, pitch: 0, roll: 0 }, { framing });
      assert.strictEqual(evalRes.isValid, true);
      assert.strictEqual(evalRes.status, "ALIGNED");
      assert.strictEqual(evalRes.feedback, "Face aligned — hold still");
      assert.strictEqual(evalRes.color, "#10b981");
    });

    it("detects horizontal and vertical off-center positioning relative to guide center", () => {
      // Horizontally shifted face: cx = 0.38 (|0.38 - 0.50| = 0.12 > max 0.07)
      const shiftedX = generateOvalLandmarks(0.38, 0.50, 0.21, 0.28);
      const framingX = calculateCircularGuideFraming({ landmarks: shiftedX, transform: mockTransform });
      assert.strictEqual(framingX.isCentered, false);

      const evalX = evaluatePoseRequirement("STRAIGHT", { hasFace: true, yaw: 0, pitch: 0 }, { framing: framingX });
      assert.strictEqual(evalX.isValid, false);
      assert.strictEqual(evalX.feedback, "Center your face in the circle");

      // Vertically shifted face: cy = 0.36 (|0.36 - 0.50| = 0.14 > max 0.08)
      const shiftedY = generateOvalLandmarks(0.50, 0.36, 0.21, 0.28);
      const framingY = calculateCircularGuideFraming({ landmarks: shiftedY, transform: mockTransform });
      assert.strictEqual(framingY.isCentered, false);

      const evalY = evaluatePoseRequirement("STRAIGHT", { hasFace: true, yaw: 0, pitch: 0 }, { framing: framingY });
      assert.strictEqual(evalY.isValid, false);
      assert.strictEqual(evalY.feedback, "Center your face in the circle");
    });

    it("rejects alignment when head roll exceeds tolerance", () => {
      const landmarks = generateOvalLandmarks(0.50, 0.50, 0.21, 0.28);
      const framing = calculateCircularGuideFraming({ landmarks, transform: mockTransform });

      const rolled = evaluatePoseRequirement("STRAIGHT", { hasFace: true, yaw: 0, pitch: 0, roll: 18 }, { framing });
      assert.strictEqual(rolled.isValid, false);
      assert.strictEqual(rolled.feedback, "Keep your head level");
      assert.strictEqual(rolled.color, "#eab308");
    });

    it("applies hysteresis to prevent rapid boundary toggling near thresholds", () => {
      // Boundary height: 0.45 (slightly below standard 0.46 entry threshold)
      const boundaryLandmarks = generateOvalLandmarks(0.50, 0.50, 0.19, 0.225); // height = 0.45

      // When entering alignment (prevAligned = false) -> rejected as TOO_FAR
      const entering = calculateCircularGuideFraming({
        landmarks: boundaryLandmarks,
        transform: mockTransform,
        options: { prevAligned: false },
      });
      assert.strictEqual(entering.distanceState, "TOO_FAR");

      // When maintaining alignment (prevAligned = true) -> hysteresis tolerance keeps OPTIMAL
      const maintaining = calculateCircularGuideFraming({
        landmarks: boundaryLandmarks,
        transform: mockTransform,
        options: { prevAligned: true },
      });
      assert.strictEqual(maintaining.distanceState, "OPTIMAL");
    });

    it("smooths framing metrics and clears immediately on face loss", () => {
      const smoother = new PrecisionFramingSmoother(0.40, 3);
      const f1 = { hasFace: true, faceWidth: 0.40, faceHeight: 0.50, centerX: 0.50, centerY: 0.50, occupancyWidth: 0.71, occupancyHeight: 0.67, minCircleMargin: 0.15 };
      const f2 = { hasFace: true, faceWidth: 0.45, faceHeight: 0.55, centerX: 0.52, centerY: 0.51, occupancyWidth: 0.80, occupancyHeight: 0.74, minCircleMargin: 0.12 };

      const s1 = smoother.update(f1);
      assert.strictEqual(s1.faceWidth, 0.40);

      const s2 = smoother.update(f2);
      // EMA: 0.4 * 0.45 + 0.6 * 0.40 = 0.42
      assert.strictEqual(Math.round(s2.faceWidth * 100) / 100, 0.42);

      // Face lost
      smoother.update(null);
      smoother.update(null);
      smoother.update(null);
      const lost = smoother.update(null);
      assert.strictEqual(lost, null);
    });
  });
});
