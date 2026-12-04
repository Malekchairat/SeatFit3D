"use strict";

(() => {
  function ellipsoidTrace(center, radii, color, angle = 0, opacity = 1, name = "Personnage") {
    const rings = 10;
    const segments = 16;
    const x = [];
    const y = [];
    const z = [];
    const i = [];
    const j = [];
    const k = [];
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    for (let ring = 0; ring <= rings; ring++) {
      const latitude = Math.PI * ring / rings;
      for (let segment = 0; segment < segments; segment++) {
        const longitude = 2 * Math.PI * segment / segments;
        const localX = radii[0] * Math.sin(latitude) * Math.cos(longitude);
        const localY = radii[1] * Math.sin(latitude) * Math.sin(longitude);
        const localZ = radii[2] * Math.cos(latitude);
        x.push(center[0] + localX * cosine + localZ * sine);
        y.push(center[1] + localY);
        z.push(center[2] - localX * sine + localZ * cosine);
        if (ring < rings) {
          const current = ring * segments + segment;
          const next = ring * segments + (segment + 1) % segments;
          const lower = (ring + 1) * segments + segment;
          const lowerNext = (ring + 1) * segments + (segment + 1) % segments;
          i.push(current, next);
          j.push(next, lowerNext);
          k.push(lower, lower);
        }
      }
    }
    return {
      type: "mesh3d", name, x, y, z, i, j, k, color, opacity, hoverinfo: "skip",
      lighting: { ambient: 0.58, diffuse: 0.72, specular: 0.24, roughness: 0.48 },
    };
  }

  function segmentTrace(start, end, radius, color, opacity, name) {
    const dx = end[0] - start[0];
    const dz = end[2] - start[2];
    const length = Math.hypot(dx, dz);
    const center = start.map((value, index) => (value + end[index]) / 2);
    return ellipsoidTrace(center, [radius, radius, length / 2 + radius * 0.55],
      color, Math.atan2(dx, dz), opacity, name);
  }

  function avatarGeometry(pose, shape, reference = false) {
    const [hipLeft, hipRight, kneeLeft, kneeRight, forward, lateral, headTilt] = pose;
    const [size, shoulders, hips] = shape;
    const heightScale = 1 + size * 0.025;
    const shoulderScale = 1 + shoulders * 0.045;
    const hipScale = 1 + hips * 0.045;
    const opacity = reference ? 0.22 : 1;
    const palette = reference
      ? { skin: "#facb9d", shirt: "#facb9d", pants: "#facb9d", hair: "#facb9d", seat: "#facb9d" }
      : { skin: "#d8a07e", shirt: "#70cbb2", pants: "#594b70", hair: "#302634", seat: "#75607e" };
    const angle = Math.max(-45, Math.min(45, forward)) * Math.PI / 180;
    const headAngle = -headTilt * Math.PI / 180;
    const pelvis = [0, lateral / 135 * 0.08, 0.9 * heightScale];
    const shoulder = [
      pelvis[0] - Math.sin(angle) * 0.55 * heightScale,
      pelvis[1],
      pelvis[2] + Math.cos(angle) * 0.55 * heightScale,
    ];
    const neck = [
      shoulder[0] - Math.sin(angle) * 0.06,
      shoulder[1],
      shoulder[2] + Math.cos(angle) * 0.06,
    ];
    const headCenter = [
      neck[0] - Math.sin(headTilt * Math.PI / 180) * 0.15,
      neck[1],
      neck[2] + Math.cos(headTilt * Math.PI / 180) * 0.16,
    ];
    const traces = [];
    const addSegment = (start, end, radius, color, name) =>
      traces.push(segmentTrace(start, end, radius, color, opacity, name));
    const addEllipsoid = (center, radii, color, rotation, name) =>
      traces.push(ellipsoidTrace(center, radii, color, rotation, opacity, name));

    if ((hipLeft + hipRight) / 2 > 35) {
      addEllipsoid([0.11, 0, 0.45], [0.29, 0.36, 0.055], palette.seat, 0, "Assise");
      addSegment([0.31, -0.31, 0.42], [0.31, 0.31, 0.42], 0.045, palette.seat, "Siège");
    }
    addSegment(pelvis, shoulder, 0.19 * shoulderScale, palette.shirt, "Buste");
    addEllipsoid(pelvis, [0.19 * hipScale, 0.23 * hipScale, 0.17], palette.pants, 0, "Bassin");

    const knees = [];
    const ankles = [];
    for (const [index, yOffset, hip, knee] of [
      [0, -0.13 * hipScale, hipLeft, kneeLeft],
      [1, 0.13 * hipScale, hipRight, kneeRight],
    ]) {
      const hipPoint = [pelvis[0], pelvis[1] + yOffset, pelvis[2] - 0.04];
      const hipAngle = hip * Math.PI / 180;
      const kneePoint = [
        hipPoint[0] - Math.sin(hipAngle) * 0.45,
        hipPoint[1],
        hipPoint[2] - Math.cos(hipAngle) * 0.45,
      ];
      const shinAngle = (hip - knee) * Math.PI / 180;
      const anklePoint = [
        kneePoint[0] - Math.sin(shinAngle) * 0.43,
        kneePoint[1],
        kneePoint[2] - Math.cos(shinAngle) * 0.43,
      ];
      addSegment(hipPoint, kneePoint, 0.095, palette.pants, `Cuisse ${index + 1}`);
      addEllipsoid(kneePoint, [0.095, 0.09, 0.09], palette.pants, 0, "Genou");
      addSegment(kneePoint, anklePoint, 0.071, palette.pants, `Jambe ${index + 1}`);
      addEllipsoid([anklePoint[0] - 0.09, anklePoint[1], Math.max(0.06, anklePoint[2])],
        [0.16, 0.085, 0.065], palette.seat, 0, "Pied");
      knees.push(kneePoint);
      ankles.push(anklePoint);
    }

    for (const side of [-1, 1]) {
      const shoulderPoint = [shoulder[0] + 0.02, shoulder[1] + side * 0.19 * shoulderScale, shoulder[2] - 0.03];
      const elbow = [shoulderPoint[0] - 0.18, shoulderPoint[1] + side * 0.04, shoulderPoint[2] - 0.23];
      const hand = [elbow[0] - 0.13, elbow[1], pelvis[2] + 0.10];
      addSegment(shoulderPoint, elbow, 0.062, palette.shirt, "Bras");
      addSegment(elbow, hand, 0.052, palette.skin, "Avant-bras");
      addEllipsoid(hand, [0.055, 0.045, 0.065], palette.skin, 0, "Main");
    }

    addSegment(shoulder, neck, 0.09, palette.skin, "Cou");
    addEllipsoid(headCenter, [0.13, 0.12, 0.16], palette.skin, headAngle, "Tête");
    const hair = [headCenter[0], headCenter[1], headCenter[2] + 0.09];
    addEllipsoid(hair, [0.13, 0.122, 0.075], palette.hair, headAngle, "Cheveux");
    const feature = (localX, localY, localZ) => [
      headCenter[0] + localX * Math.cos(headAngle) + localZ * Math.sin(headAngle),
      headCenter[1] + localY,
      headCenter[2] - localX * Math.sin(headAngle) + localZ * Math.cos(headAngle),
    ];
    addEllipsoid(feature(-0.12, 0, 0.005), [0.035, 0.035, 0.045], palette.skin, headAngle, "Nez");
    for (const side of [-1, 1]) {
      addEllipsoid(feature(-0.075, side * 0.047, 0.045), [0.012, 0.017, 0.014],
        "#392d36", headAngle, "Œil");
    }

    return { traces, landmarks: [pelvis, shoulder, neck, headCenter, knees[0], knees[1], ankles[0], ankles[1]] };
  }

  window.SeatFitAvatarGeometry = avatarGeometry;
})();
