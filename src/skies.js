// Made by tools/prep-assets.mjs from the photo skies (Poly Haven, CC0). Don't edit by hand.
// sunU/sunEl: where the sun is in the photo; low: degrees below the horizon the image runs;
// horizon/low10/top: the photo's average colour at the horizon, a little above it, and high up.
export const SKIES = {
  "midday": {
    "file": "assets/sky/midday.jpg",
    "sunU": 0.5953,
    "sunEl": 47.9,
    "low": 6,
    "horizon": "#cccfd8",
    "low10": "#c6cfdd",
    "top": "#bcc7da"
  },
  "clear": {
    "file": "assets/sky/clear.jpg",
    "sunU": 0.6002,
    "sunEl": 42.8,
    "low": 6,
    "horizon": "#d8dde3",
    "low10": "#c8d9e6",
    "top": "#8ba6c5"
  },
  "morning": {
    "file": "assets/sky/morning.jpg",
    "sunU": 0.5973,
    "sunEl": 28.3,
    "low": 6,
    "horizon": "#e9eef3",
    "low10": "#d5e8f4",
    "top": "#6d99cf"
  },
  "evening": {
    "file": "assets/sky/evening.jpg",
    "sunU": 0.6066,
    "sunEl": 8,
    "low": 6,
    "horizon": "#b4b1ae",
    "low10": "#b9c0c6",
    "top": "#6b89ad"
  },
  "overcast": {
    "file": "assets/sky/overcast.jpg",
    "sunU": 0.5817,
    "sunEl": 23.2,
    "low": 6,
    "horizon": "#aaadb4",
    "low10": "#babec6",
    "top": "#c4cbd6"
  }
};
