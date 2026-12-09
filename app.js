"use strict";

const portrait = document.getElementById("portrait");
const context = portrait.getContext("2d");
const ambient = document.getElementById("ambient");
const ambientContext = ambient.getContext("2d");
const TEXT_RAMP = " .'`^,:;!+*?%S#@";
const BINARY_RAMP = " .:01";
const BACKGROUND = "#0a0c12";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let sourceImage = null;
let cells = [];
let columns = 0;
let rows = 0;
let cellWidth = 5;
let cellHeight = 7;
let baseLayer = null;
let ramp = TEXT_RAMP;
let scatter = 0.8;
let radius = 68;
let monochrome = false;
let pointer = { x: -1000, y: -1000, active: false };
let imageUrl = null;
let particles = [];
let scene = "stars";
let lastFrame = 0;
let particlesRunning = false;

const sizeInput = document.getElementById("size");
const radiusInput = document.getElementById("rad");
const scatterInput = document.getElementById("sct");
const emptyState = document.getElementById("empty-state");
const preview = document.getElementById("preview");
const previewImage = document.getElementById("snap");
const downloadLink = document.getElementById("download");

function makeSample() {
  const sample = document.createElement("canvas");
  sample.width = 640;
  sample.height = 760;
  const sampleContext = sample.getContext("2d");
  const backdrop = sampleContext.createLinearGradient(0, 0, 640, 760);
  backdrop.addColorStop(0, "#252446");
  backdrop.addColorStop(1, "#101a20");
  sampleContext.fillStyle = backdrop;
  sampleContext.fillRect(0, 0, sample.width, sample.height);
  sampleContext.fillStyle = "rgba(201,243,106,.10)";
  sampleContext.beginPath();
  sampleContext.arc(490, 150, 100, 0, Math.PI * 2);
  sampleContext.fill();

  const hair = sampleContext.createRadialGradient(320, 260, 20, 320, 290, 255);
  hair.addColorStop(0, "#ecc29e");
  hair.addColorStop(.65, "#b97554");
  hair.addColorStop(1, "#281f30");
  sampleContext.fillStyle = hair;
  sampleContext.beginPath();
  sampleContext.ellipse(320, 330, 205, 255, 0, 0, Math.PI * 2);
  sampleContext.fill();
  sampleContext.fillStyle = "#34212a";
  sampleContext.beginPath();
  sampleContext.ellipse(320, 280, 190, 210, 0, Math.PI, Math.PI * 2);
  sampleContext.fill();
  sampleContext.fillStyle = "#29202a";
  sampleContext.beginPath();
  sampleContext.ellipse(250, 325, 29, 11, 0, 0, Math.PI * 2);
  sampleContext.ellipse(390, 325, 29, 11, 0, 0, Math.PI * 2);
  sampleContext.fill();
  sampleContext.strokeStyle = "#52372f";
  sampleContext.lineWidth = 8;
  sampleContext.beginPath();
  sampleContext.moveTo(320, 340);
  sampleContext.lineTo(305, 405);
  sampleContext.lineTo(329, 410);
  sampleContext.stroke();
  sampleContext.strokeStyle = "#873f50";
  sampleContext.lineWidth = 10;
  sampleContext.beginPath();
  sampleContext.arc(320, 435, 47, .2, Math.PI - .2);
  sampleContext.stroke();
  sampleContext.fillStyle = "#1a2830";
  sampleContext.beginPath();
  sampleContext.moveTo(110, 760);
  sampleContext.quadraticCurveTo(130, 585, 275, 555);
  sampleContext.quadraticCurveTo(320, 590, 365, 555);
  sampleContext.quadraticCurveTo(510, 585, 530, 760);
  sampleContext.fill();
  sampleContext.fillStyle = "#e8e4da";
  sampleContext.font = "500 18px sans-serif";
  sampleContext.textAlign = "center";
  sampleContext.fillText("YOUR PHOTO GOES HERE", 320, 710);

  const image = new Image();
  image.onload = () => {
    sourceImage = image;
    renderPortrait();
  };
  image.src = sample.toDataURL("image/png");
}

function getDisplaySize() {
  const frame = document.querySelector(".canvas-wrap");
  const mobile = window.matchMedia("(max-width: 700px)").matches;
  const maxWidth = Math.max(180, frame.clientWidth - (mobile ? 20 : 60));
  const maxHeight = Math.max(220, Math.min(window.innerHeight * (mobile ? 0.68 : 0.72), 1000));
  const scale = Math.min(maxWidth / sourceImage.width, maxHeight / sourceImage.height);
  return {
    width: Math.max(1, Math.round(sourceImage.width * scale)),
    height: Math.max(1, Math.round(sourceImage.height * scale))
  };
}

function renderPortrait() {
  if (!sourceImage) return;

  const display = getDisplaySize();
  cellWidth = Number(sizeInput.value);
  cellHeight = Math.max(6, Math.round(cellWidth * 1.32));
  columns = Math.max(1, Math.floor(display.width / cellWidth));
  rows = Math.max(1, Math.floor(display.height / cellHeight));
  const cssWidth = columns * cellWidth;
  const cssHeight = rows * cellHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  portrait.width = Math.round(cssWidth * dpr);
  portrait.height = Math.round(cssHeight * dpr);
  portrait.style.width = `${cssWidth}px`;
  portrait.style.height = `${cssHeight}px`;

  const sample = document.createElement("canvas");
  sample.width = columns;
  sample.height = rows;
  const sampleContext = sample.getContext("2d", { willReadFrequently: true });
  sampleContext.drawImage(sourceImage, 0, 0, columns, rows);
  const pixels = sampleContext.getImageData(0, 0, columns, rows).data;
  const lightness = new Float32Array(columns * rows);
  for (let i = 0; i < lightness.length; i++) {
    const offset = i * 4;
    lightness[i] = (0.2126 * pixels[offset] + 0.7152 * pixels[offset + 1] + 0.0722 * pixels[offset + 2]) / 255;
  }

  const sorted = Array.from(lightness).sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.015)] || 0;
  const high = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.985))] || 1;
  const spread = Math.max(0.12, high - low);
  cells = new Array(lightness.length);
  for (let i = 0; i < lightness.length; i++) {
    const offset = i * 4;
    const lum = Math.pow(Math.max(0, Math.min(1, (lightness[i] - low) / spread)), 0.82);
    const gain = Math.min(3.2, lum / Math.max(lightness[i], 0.025));
    const red = Math.min(255, pixels[offset] * gain);
    const green = Math.min(255, pixels[offset + 1] * gain);
    const blue = Math.min(255, pixels[offset + 2] * gain);
    cells[i] = { r: red, g: green, b: blue, lum };
  }

  baseLayer = document.createElement("canvas");
  baseLayer.width = portrait.width;
  baseLayer.height = portrait.height;
  const baseContext = baseLayer.getContext("2d");
  baseContext.setTransform(dpr, 0, 0, dpr, 0, 0);
  baseContext.fillStyle = BACKGROUND;
  baseContext.fillRect(0, 0, cssWidth, cssHeight);
  baseContext.font = `500 ${cellHeight}px "DM Mono", "Courier New", monospace`;
  baseContext.textBaseline = "top";
  baseContext.textAlign = "left";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const cell = cells[y * columns + x];
      if (cell.lum < 0.045) continue;
      baseContext.fillStyle = colorFor(cell);
      baseContext.fillText(ramp[Math.min(ramp.length - 1, Math.floor(cell.lum * ramp.length))], x * cellWidth, y * cellHeight);
    }
  }

  document.getElementById("canvas-size").textContent = `${columns} × ${rows} LETTERS`;
  document.getElementById("file-name").textContent = document.getElementById("file").files[0]?.name || "Sample portrait";
  emptyState.hidden = true;
  pointer.active = false;
  drawPortrait();
}

function colorFor(cell) {
  if (monochrome) {
    const value = Math.round(112 + cell.lum * 143);
    return `rgb(${value},${value},${value})`;
  }
  return `rgb(${Math.round(cell.r)},${Math.round(cell.g)},${Math.round(cell.b)})`;
}

function drawPortrait() {
  if (!baseLayer) return;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, portrait.width, portrait.height);
  context.drawImage(baseLayer, 0, 0);
  const dpr = portrait.width / (columns * cellWidth);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (pointer.active) {
    const xMin = Math.max(0, Math.floor((pointer.x - radius) / cellWidth));
    const xMax = Math.min(columns - 1, Math.floor((pointer.x + radius) / cellWidth));
    const yMin = Math.max(0, Math.floor((pointer.y - radius) / cellHeight));
    const yMax = Math.min(rows - 1, Math.floor((pointer.y + radius) / cellHeight));
    context.fillStyle = BACKGROUND;
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const distance = Math.hypot(x * cellWidth + cellWidth / 2 - pointer.x, y * cellHeight + cellHeight / 2 - pointer.y);
        if (distance <= radius) context.fillRect(x * cellWidth, y * cellHeight, cellWidth, cellHeight);
      }
    }

    context.font = `500 ${cellHeight}px "DM Mono", "Courier New", monospace`;
    context.textBaseline = "top";
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const centerX = x * cellWidth + cellWidth / 2;
        const centerY = y * cellHeight + cellHeight / 2;
        const distance = Math.hypot(centerX - pointer.x, centerY - pointer.y);
        if (distance > radius) continue;
        const falloff = Math.pow(1 - distance / radius, 1.5);
        const cell = cells[y * columns + x];
        if (cell.lum < 0.045) continue;
        const jitterX = (Math.random() - .5) * falloff * cellWidth * .6 + ((centerX - pointer.x) / (distance || 1)) * falloff * cellWidth * scatter;
        const jitterY = (Math.random() - .5) * falloff * cellHeight * .45 + ((centerY - pointer.y) / (distance || 1)) * falloff * cellHeight * scatter;
        context.fillStyle = colorFor({
          r: Math.min(255, cell.r * (1 + falloff * .55)),
          g: Math.min(255, cell.g * (1 + falloff * .55)),
          b: Math.min(255, cell.b * (1 + falloff * .55)),
          lum: Math.min(1, cell.lum + falloff * .22)
        });
        const rampIndex = Math.min(ramp.length - 1, Math.floor(Math.min(1, cell.lum + falloff * .22) * ramp.length));
        context.fillText(ramp[rampIndex], x * cellWidth + jitterX, y * cellHeight + jitterY);
      }
    }

    const glow = context.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, radius);
    glow.addColorStop(0, "rgba(255,210,157,.19)");
    glow.addColorStop(.48, "rgba(255,160,119,.07)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    context.globalCompositeOperation = "lighter";
    context.fillStyle = glow;
    context.beginPath();
    context.arc(pointer.x, pointer.y, radius, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = "source-over";
  }
}

function updatePointer(event) {
  const bounds = portrait.getBoundingClientRect();
  pointer.x = (event.clientX - bounds.left) * (portrait.width / bounds.width) / (portrait.width / (columns * cellWidth));
  pointer.y = (event.clientY - bounds.top) * (portrait.height / bounds.height) / (portrait.height / (rows * cellHeight));
  pointer.active = true;
  drawPortrait();
}

portrait.addEventListener("pointermove", updatePointer);
portrait.addEventListener("pointerdown", (event) => {
  portrait.setPointerCapture(event.pointerId);
  updatePointer(event);
});
portrait.addEventListener("pointerleave", () => {
  pointer.active = false;
  drawPortrait();
});
portrait.addEventListener("pointerup", (event) => {
  if (event.pointerType !== "mouse") {
    pointer.active = false;
    drawPortrait();
  }
});

document.getElementById("file").addEventListener("change", (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    document.getElementById("canvas-size").textContent = "PLEASE CHOOSE AN IMAGE FILE";
    event.target.value = "";
    return;
  }
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    sourceImage = image;
    renderPortrait();
  };
  image.onerror = () => {
    URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    event.target.value = "";
    document.getElementById("canvas-size").textContent = "COULD NOT LOAD IMAGE";
  };
  image.src = imageUrl;
});

sizeInput.addEventListener("input", () => {
  document.getElementById("size-value").value = `${sizeInput.value} px`;
  renderPortrait();
});
radiusInput.addEventListener("input", () => {
  radius = Number(radiusInput.value);
  document.getElementById("rad-value").value = `${radius} px`;
  drawPortrait();
});
scatterInput.addEventListener("input", () => {
  scatter = Number(scatterInput.value);
  document.getElementById("sct-value").value = scatter.toFixed(1);
});

document.getElementById("bin").addEventListener("click", (event) => {
  const enabled = event.currentTarget.getAttribute("aria-pressed") !== "true";
  event.currentTarget.setAttribute("aria-pressed", String(enabled));
  ramp = enabled ? BINARY_RAMP : TEXT_RAMP;
  renderPortrait();
});
document.getElementById("mono").addEventListener("click", (event) => {
  monochrome = event.currentTarget.getAttribute("aria-pressed") !== "true";
  event.currentTarget.setAttribute("aria-pressed", String(monochrome));
  renderPortrait();
});

document.getElementById("scene").addEventListener("change", (event) => {
  scene = event.target.value;
  createParticles();
});

function exportPortrait() {
  if (!baseLayer) return;
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = baseLayer.width;
  exportCanvas.height = baseLayer.height;
  exportCanvas.getContext("2d").drawImage(baseLayer, 0, 0);
  const imageData = exportCanvas.toDataURL("image/png");
  previewImage.src = imageData;
  downloadLink.href = imageData;
  preview.hidden = false;
  document.getElementById("close").focus();
}

document.getElementById("save").addEventListener("click", exportPortrait);
document.getElementById("close").addEventListener("click", () => { preview.hidden = true; });
preview.addEventListener("click", (event) => {
  if (event.target === preview) preview.hidden = true;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") preview.hidden = true;
});

function resizeAmbient() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ambient.width = Math.round(window.innerWidth * dpr);
  ambient.height = Math.round(window.innerHeight * dpr);
  ambientContext.setTransform(dpr, 0, 0, dpr, 0, 0);
  createParticles();
}

function createParticles() {
  const area = window.innerWidth * window.innerHeight;
  const count = scene === "off" || reducedMotion.matches ? 0 : Math.min(90, Math.max(20, Math.round(area / 16000)));
  particles = Array.from({ length: count }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    size: scene === "rain" ? 7 + Math.random() * 12 : 1.2 + Math.random() * 3,
    speed: scene === "snow" ? .22 + Math.random() * .65 : scene === "rain" ? 4 + Math.random() * 6 : .25 + Math.random() * .7,
    drift: (Math.random() - .5) * .75,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2
  }));
}

function drawParticles(timestamp) {
  const elapsed = Math.min(40, timestamp - (lastFrame || timestamp));
  lastFrame = timestamp;
  ambientContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
  for (const particle of particles) {
    particle.y += particle.speed * elapsed * .035;
    particle.x += (particle.drift + Math.sin(timestamp * .0005 + particle.phase) * .32) * elapsed * .035;
    if (particle.y > window.innerHeight + 20) {
      particle.y = -20;
      particle.x = Math.random() * window.innerWidth;
    }
    if (particle.x < -20) particle.x = window.innerWidth + 20;
    if (particle.x > window.innerWidth + 20) particle.x = -20;

    ambientContext.save();
    ambientContext.translate(particle.x, particle.y);
    ambientContext.globalAlpha = scene === "rain" ? .22 : .48;
    if (scene === "stars") {
      ambientContext.fillStyle = "#d6edac";
      ambientContext.shadowBlur = 9;
      ambientContext.shadowColor = "#c9f36a";
      ambientContext.beginPath();
      ambientContext.arc(0, 0, particle.size, 0, Math.PI * 2);
      ambientContext.fill();
      ambientContext.shadowBlur = 0;
    } else if (scene === "snow") {
      ambientContext.fillStyle = "#dce9ff";
      ambientContext.beginPath();
      ambientContext.arc(0, 0, particle.size, 0, Math.PI * 2);
      ambientContext.fill();
    } else if (scene === "leaves") {
      ambientContext.rotate(particle.rotation + timestamp * .00015);
      ambientContext.fillStyle = "#b4d977";
      ambientContext.beginPath();
      ambientContext.ellipse(0, 0, particle.size * 1.5, particle.size * .65, 0, 0, Math.PI * 2);
      ambientContext.fill();
    } else if (scene === "rain") {
      ambientContext.strokeStyle = "#9bb9e7";
      ambientContext.lineWidth = 1;
      ambientContext.beginPath();
      ambientContext.moveTo(0, 0);
      ambientContext.lineTo(-2, particle.size);
      ambientContext.stroke();
    }
    ambientContext.restore();
  }
  if (!reducedMotion.matches) {
    requestAnimationFrame(drawParticles);
  } else {
    particlesRunning = false;
  }
}

function animateParticles() {
  if (particlesRunning || reducedMotion.matches) return;
  particlesRunning = true;
  requestAnimationFrame(drawParticles);
}

window.addEventListener("resize", () => {
  resizeAmbient();
  renderPortrait();
});
function handleMotionPreferenceChange() {
  createParticles();
  animateParticles();
}

if (reducedMotion.addEventListener) {
  reducedMotion.addEventListener("change", handleMotionPreferenceChange);
} else {
  reducedMotion.addListener(handleMotionPreferenceChange);
}

document.getElementById("size-value").value = `${sizeInput.value} px`;
document.getElementById("rad-value").value = `${radiusInput.value} px`;
document.getElementById("sct-value").value = Number(scatterInput.value).toFixed(1);
makeSample();
resizeAmbient();
animateParticles();
