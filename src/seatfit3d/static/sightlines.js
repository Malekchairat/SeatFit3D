"use strict";

// Coordinates are measured in centimetres. The front seat stays at floor level.
function sightlineMargin(front, rear, rise, pitch, screen, eyeError = 0, headError = 0) {
  const [eyeX, eyeOffset] = rear.eye;
  const eyeY = 45 + rise + eyeOffset + eyeError;
  return Math.min(...front.head.map(([x, y]) => {
    const fraction = (pitch + x - eyeX) / (430 - eyeX);
    const rayY = eyeY + fraction * (screen - eyeY);
    return rayY - (45 + y + headError);
  }));
}

function audienceStudy(profiles, rise, pitch, screen, tolerance) {
  const rows = [];
  for (const [frontKey, front] of Object.entries(profiles)) {
    for (const [rearKey, rear] of Object.entries(profiles)) {
      const lower = sightlineMargin(front, rear, rise, pitch, screen, -tolerance, tolerance);
      const upper = sightlineMargin(front, rear, rise, pitch, screen, tolerance, -tolerance);
      const margin = sightlineMargin(front, rear, rise, pitch, screen);
      const status = lower >= 0 ? "Visible" : upper < 0 ? "Masqué" : "Incertain";
      rows.push({frontKey, rearKey, margin, lower, upper, status});
    }
  }
  return rows;
}
