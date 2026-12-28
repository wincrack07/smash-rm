// Ignore individual stalls. Reduce work promptly under sustained load, then
// require several seconds of smooth frames before trying a sharper image.
export function createAutoQuality() {
  const scales = [1, 0.84, 0.70, 0.56];
  let level = 0, slow = 0, smooth = 0, recovery = 5;
  function reset() {
    level = slow = smooth = 0;
    recovery = 5;
  }
  function sample(seconds) {
    const dt = Math.min(seconds, 0.10);
    if (dt > 0.023) {
      slow += dt;
      smooth = Math.max(0, smooth - dt * 5);
    } else {
      slow = Math.max(0, slow - dt);
      smooth = dt < 0.019 ? smooth + dt : Math.max(0, smooth - dt);
    }
    if (slow >= 0.35 && level < scales.length - 1) {
      level++;
    } else if (level > 0 && smooth >= recovery) {
      level--;
      // Back off further probes on devices that can only hold the lower tier.
      recovery = Math.min(30, recovery * 2);
    } else {
      return false;
    }
    slow = smooth = 0;
    return true;
  }
  return { reset, sample, get scale() { return scales[level]; } };
}
