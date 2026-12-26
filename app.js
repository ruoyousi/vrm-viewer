import * as THREE from "./lib/three-bundle.js";
import { OrbitControls, GLTFLoader, VRMLoaderPlugin, VRMUtils } from "./lib/three-bundle.js";

const DEG = Math.PI / 180;
const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (t) => t * t * (3 - 2 * t);

/* 角色整体沿 z 轴位移的可视范围（米），避免走近后头部被裁切或走得太远 */
const ROOT_Z_MIN = -0.8;
const ROOT_Z_MAX = 0.5;
const clampRootZ = (v) => Math.min(ROOT_Z_MAX, Math.max(ROOT_Z_MIN, v));

/* 角色左右位移范围（米） */
const ROOT_X_MIN = -1.1;
const ROOT_X_MAX = 1.1;
const clampRootX = (v) => Math.min(ROOT_X_MAX, Math.max(ROOT_X_MIN, v));

/* 脸红时面部皮肤材质的混色目标 */
const BLUSH_TINT = new THREE.Color(1, 0.42, 0.5);

/* -------------------------------------------------------------------------- */
/* 骨骼与表情名称                                                              */
/* -------------------------------------------------------------------------- */

const BONE_GROUPS = [
  { label: "躯干", bones: ["hips", "spine", "chest", "upperChest", "neck", "head"] },
  { label: "左臂", bones: ["leftShoulder", "leftUpperArm", "leftLowerArm", "leftHand"] },
  { label: "右臂", bones: ["rightShoulder", "rightUpperArm", "rightLowerArm", "rightHand"] },
  { label: "左腿", bones: ["leftUpperLeg", "leftLowerLeg", "leftFoot", "leftToes"] },
  { label: "右腿", bones: ["rightUpperLeg", "rightLowerLeg", "rightFoot", "rightToes"] },
];

const BONE_LABELS = {
  hips: "腰部",
  spine: "脊柱",
  chest: "胸部",
  upperChest: "上胸",
  neck: "颈部",
  head: "头部",
  leftShoulder: "左肩",
  leftUpperArm: "左上臂",
  leftLowerArm: "左前臂",
  leftHand: "左手",
  rightShoulder: "右肩",
  rightUpperArm: "右上臂",
  rightLowerArm: "右前臂",
  rightHand: "右手",
  leftUpperLeg: "左大腿",
  leftLowerLeg: "左小腿",
  leftFoot: "左脚",
  leftToes: "左脚趾",
  rightUpperLeg: "右大腿",
  rightLowerLeg: "右小腿",
  rightFoot: "右脚",
  rightToes: "右脚趾",
};

const EXPRESSION_LABELS = {
  happy: "开心",
  angry: "生气",
  sad: "难过",
  relaxed: "放松",
  surprised: "惊讶",
  aa: "口型 A",
  ih: "口型 I",
  ou: "口型 U",
  ee: "口型 E",
  oh: "口型 O",
  blink: "眨眼",
  blinkLeft: "左眼闭合",
  blinkRight: "右眼闭合",
  neutral: "自然",
};

const AVATAR_USAGE_LABELS = {
  onlyAuthor: "仅作者本人",
  everyone: "所有人",
  onlySeparatelyLicensedPerson: "需单独授权",
  OnlyAuthor: "仅作者本人",
  Everyone: "所有人",
  ExplicitlyLicensedPerson: "需单独授权",
};

const COMMERCIAL_USAGE_LABELS = {
  personalNonProfit: "个人非盈利",
  personalProfit: "个人盈利",
  corporation: "企业使用",
  PersonalNonProfit: "个人非盈利",
  PersonalProfit: "个人盈利",
  Corporation: "企业使用",
};

const MODIFICATION_LABELS = {
  prohibited: "禁止修改",
  allowModification: "允许修改",
  allowModificationRedistribution: "允许修改并再分发",
};

/* -------------------------------------------------------------------------- */
/* 默认姿势与姿势预设                                                          */
/* -------------------------------------------------------------------------- */

function defaultPoseBones() {
  return {
    leftUpperArm: { x: 0, y: 0, z: -62 },
    leftLowerArm: { x: -8, y: 0, z: 0 },
    rightUpperArm: { x: 0, y: 0, z: 62 },
    rightLowerArm: { x: -8, y: 0, z: 0 },
    leftUpperLeg: { x: 0, y: 0, z: 3 },
    rightUpperLeg: { x: 0, y: 0, z: -3 },
    leftLowerLeg: { x: 0, y: 0, z: 0 },
    rightLowerLeg: { x: 0, y: 0, z: 0 },
    leftFoot: { x: 0, y: 0, z: 0 },
    rightFoot: { x: 0, y: 0, z: 0 },
  };
}

const POSE_PRESETS = [
  {
    id: "stand",
    label: "默认站姿",
    build: () => defaultPoseBones(),
  },
  {
    id: "tpose",
    label: "T 字姿",
    build: () => ({
      ...defaultPoseBones(),
      leftUpperArm: { x: 0, y: 0, z: 0 },
      leftLowerArm: { x: 0, y: 0, z: 0 },
      rightUpperArm: { x: 0, y: 0, z: 0 },
      rightLowerArm: { x: 0, y: 0, z: 0 },
    }),
  },
  {
    id: "raise",
    label: "双手举起",
    build: () => ({
      ...defaultPoseBones(),
      leftUpperArm: { x: 0, y: 0, z: 46 },
      rightUpperArm: { x: 0, y: 0, z: -46 },
      leftLowerArm: { x: -6, y: 0, z: 18 },
      rightLowerArm: { x: -6, y: 0, z: -18 },
    }),
  },
];

/* -------------------------------------------------------------------------- */
/* 预置动画（从 animations.json 加载，可单独复用/编辑）                        */
/* -------------------------------------------------------------------------- */

let ANIMATIONS = {};

async function loadAnimations() {
  const response = await fetch("./animations.json", { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`animations.json 加载失败：HTTP ${response.status}`);
  }
  const data = await response.json();
  ANIMATIONS = data.animations || data;
  return ANIMATIONS;
}

/* -------------------------------------------------------------------------- */
/* DOM                                                                         */
/* -------------------------------------------------------------------------- */

const canvas = document.getElementById("canvas");
const modelNameEl = document.getElementById("model-name");
const loadingEl = document.getElementById("loading");
const loadingTextEl = document.getElementById("loading-text");
const loadingProgressEl = document.getElementById("loading-progress");
const toastEl = document.getElementById("toast");
const expressionListEl = document.getElementById("expression-list");
const boneSelectEl = document.getElementById("bone-select");
const poseSlidersEl = document.getElementById("pose-sliders");
const posePresetsEl = document.getElementById("pose-presets");
const animListEl = document.getElementById("anim-list");
const animNameEl = document.getElementById("anim-name");
const animProgressEl = document.getElementById("anim-progress");
const bgLayerEl = document.getElementById("bg-layer");
const bgListEl = document.getElementById("bg-list");
const emotionPresetsEl = document.getElementById("emotion-presets");
const diceResultEl = document.getElementById("dice-result");
const btnDiceEl = document.getElementById("btn-dice");
const toggleSpeechEl = document.getElementById("toggle-speech");
const voiceStatusEl = document.getElementById("voice-status");
const ttsBaseUrlEl = document.getElementById("tts-base-url");
const ttsModelEl = document.getElementById("tts-model");
const ttsApiKeyEl = document.getElementById("tts-api-key");
const ttsVoiceEl = document.getElementById("tts-voice");
const ttsSavedEl = document.getElementById("tts-saved");
const rpsResultEl = document.getElementById("rps-result");
const rpsChoicesEl = document.getElementById("rps-choices");
const panelEl = document.querySelector(".panel");
const panelOpenEl = document.getElementById("btn-panel-open");
const panelToggleEl = document.getElementById("btn-panel-toggle");
const fileInputEl = document.getElementById("file-input");
const lookCameraEl = document.getElementById("look-camera");
const autoBlinkEl = document.getElementById("auto-blink");
const autoRotateEl = document.getElementById("auto-rotate");

/* -------------------------------------------------------------------------- */
/* 渲染器 / 场景 / 相机                                                        */
/* -------------------------------------------------------------------------- */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.05, 50);
camera.position.set(0, 1.05, 3.3);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.85, 0);
controls.minDistance = 0.6;
controls.maxDistance = 9;
controls.minPolarAngle = 0.08;
controls.maxPolarAngle = Math.PI * 0.55;
controls.autoRotateSpeed = 1.4;

/* 灯光 */
const hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.7);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
keyLight.position.set(2, 3.2, 3.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -2.6;
keyLight.shadow.camera.right = 2.6;
keyLight.shadow.camera.top = 3.2;
keyLight.shadow.camera.bottom = -0.5;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 12;
keyLight.shadow.bias = -0.0004;
keyLight.target.position.set(0, 0.85, 0);
scene.add(keyLight);
scene.add(keyLight.target);

const fillLight = new THREE.DirectionalLight(0x9bb8ff, 0.85);
fillLight.position.set(-3, 1.6, 2);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xb08bff, 0.7);
rimLight.position.set(0, 2.4, -3.2);
scene.add(rimLight);

const ambient = new THREE.AmbientLight(0xffffff, 0.35);
scene.add(ambient);

/* 地面阴影与网格 */
const shadowFloor = new THREE.Mesh(
  new THREE.CircleGeometry(4, 64),
  new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.24 })
);
shadowFloor.rotation.x = -Math.PI / 2;
shadowFloor.receiveShadow = true;
scene.add(shadowFloor);

const grid = new THREE.GridHelper(8, 32, 0x4a5a7a, 0x2a3448);
grid.material.transparent = true;
grid.material.opacity = 0.28;
grid.position.y = 0.002;
scene.add(grid);

/* -------------------------------------------------------------------------- */
/* 状态                                                                        */
/* -------------------------------------------------------------------------- */

const state = {
  vrm: null,
  nodes: new Map(),
  restQuats: new Map(),
  restHipsPos: new THREE.Vector3(),
  humanoidNames: [],
  expressionNames: [],
  exprBase: {},
  pose: { hipsY: 0, bones: defaultPoseBones() },
  posture: "stand",
  anim: null,
  autoBlink: true,
  blink: { next: 2.5, start: -1 },
  lookAtCamera: true,
  modelHeight: 1.5,
  fileName: "model.vrm",
  fileSize: null,
  generator: "",
  selectedBone: "head",
  background: "default",
  rootZ: 0,
  rootBaseZ: 0,
  rootX: 0,
  rootBaseX: 0,
  rootRotY: 0,
  blush: 0,
  breathRate: 1,
  emotionId: null,
  faceMaterials: [],
  sleeping: false,
  idleTimer: 0,
  idleCooldown: 10,
  loadId: 0,
  dice: null,
  speech: true,
};

const clock = new THREE.Clock();
const loader = new GLTFLoader();
loader.register((parser) => new VRMLoaderPlugin(parser));

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();

/* -------------------------------------------------------------------------- */
/* 通用 UI                                                                     */
/* -------------------------------------------------------------------------- */

let toastTimer = 0;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2600);
}

function showLoading(text) {
  loadingTextEl.textContent = text;
  loadingProgressEl.style.width = "0%";
  loadingEl.classList.remove("hidden");
}

function setLoadingProgress(ratio) {
  if (ratio == null) return;
  const pct = Math.round(clamp01(ratio) * 100);
  loadingProgressEl.style.width = `${pct}%`;
  loadingTextEl.textContent = `正在加载模型… ${pct}%`;
}

function hideLoading() {
  loadingEl.classList.add("hidden");
}

/* -------------------------------------------------------------------------- */
/* 语音：MiMo TTS 优先，失败时回退 WebSpeech                                   */
/* -------------------------------------------------------------------------- */

/* 默认仅本地自用，Key 直接放在前端；部署到公网前请改为服务端代理 */
const TTS_STORAGE_KEY = "vrm-viewer.tts";
const TTS_DEFAULTS = {
  baseUrl: "https://api.xiaomimimo.com/v1",
  model: "mimo-v2.5-tts-voicedesign",
  apiKey: "",
  voice: "甜美萝莉女声，音调偏高，音色软萌清澈，带轻微鼻音和撒娇感，咬字自然、尾音上扬，气息轻短，语速轻快，参考林志玲娃娃音的甜柔气质。",
};
const MIMO_TTS_SAMPLE_RATE = 24000;
const MIMO_TTS_TIMEOUT = 20000;
const MIMO_TTS_CACHE_LIMIT = 24;
/* 等待语音就绪的最长时间，超时后先播动画并回退系统语音 */
const VOICE_SYNC_TIMEOUT = 5000;

const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;
const speechCache = new Map();

let preferredVoice = null;
let ttsAudio = null;
let ttsUrl = null;
let ttsController = null;
let ttsRequestId = 0;
let ttsSavedTimer = 0;
/* 等待语音合成完成后再启动的动画 */
let pendingAnimStart = null;

const ttsSettings = loadTtsSettings();

function loadTtsSettings() {
  try {
    const raw = localStorage.getItem(TTS_STORAGE_KEY);
    if (!raw) return { ...TTS_DEFAULTS };
    const data = JSON.parse(raw);
    return {
      baseUrl: typeof data.baseUrl === "string" ? data.baseUrl : TTS_DEFAULTS.baseUrl,
      model: typeof data.model === "string" ? data.model : TTS_DEFAULTS.model,
      apiKey: typeof data.apiKey === "string" ? data.apiKey : TTS_DEFAULTS.apiKey,
      voice: typeof data.voice === "string" ? data.voice : TTS_DEFAULTS.voice,
    };
  } catch (_) {
    return { ...TTS_DEFAULTS };
  }
}

function ttsEndpoint() {
  const base = (ttsSettings.baseUrl || "").trim().replace(/\/+$/, "") || TTS_DEFAULTS.baseUrl;
  return base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
}

function ttsModelName() {
  return (ttsSettings.model || "").trim() || TTS_DEFAULTS.model;
}

function ttsApiKey() {
  return (ttsSettings.apiKey || "").trim();
}

function ttsVoicePrompt() {
  return (ttsSettings.voice || "").trim() || TTS_DEFAULTS.voice;
}

function saveTtsSettings() {
  if (!ttsBaseUrlEl) return;
  ttsSettings.baseUrl = ttsBaseUrlEl.value.trim();
  ttsSettings.model = ttsModelEl.value.trim();
  ttsSettings.apiKey = ttsApiKeyEl.value.trim();
  ttsSettings.voice = ttsVoiceEl.value.trim();
  try {
    localStorage.setItem(TTS_STORAGE_KEY, JSON.stringify(ttsSettings));
  } catch (_) {
    /* 隐私模式等场景下 localStorage 可能不可用 */
  }
  /* 配置变更后旧音色缓存失效 */
  speechCache.clear();
  if (ttsSavedEl) {
    ttsSavedEl.textContent = "已保存";
    window.clearTimeout(ttsSavedTimer);
    ttsSavedTimer = window.setTimeout(() => {
      ttsSavedEl.textContent = "自动保存";
    }, 1500);
  }
}

function initTtsSettings() {
  if (!ttsBaseUrlEl) return;
  ttsBaseUrlEl.value = ttsSettings.baseUrl;
  ttsModelEl.value = ttsSettings.model;
  ttsApiKeyEl.value = ttsSettings.apiKey;
  ttsVoiceEl.value = ttsSettings.voice;
  [ttsBaseUrlEl, ttsModelEl, ttsApiKeyEl, ttsVoiceEl].forEach((el) => {
    el.addEventListener("input", saveTtsSettings);
  });
}

function updateVoiceStatus(text) {
  if (!voiceStatusEl) return;
  if (!state.speech) {
    voiceStatusEl.textContent = "语音已关闭";
    return;
  }
  voiceStatusEl.textContent = text || "MiMo 语音";
}

function refreshVoiceList() {
  if (!speechSupported) return;
  const voices = window.speechSynthesis.getVoices() || [];
  const zhVoices = voices.filter((voice) => /^zh/i.test(voice.lang));
  preferredVoice =
    zhVoices.find((voice) => /yaoyao/i.test(voice.name)) ||
    zhVoices.find((voice) => /xiaoyi|xiaoxiao|huihui|tingting|female|女/i.test(voice.name)) ||
    zhVoices.find((voice) => /^zh[-_]?(CN|Hans)/i.test(voice.lang)) ||
    zhVoices[0] ||
    null;
}

function cancelSystemSpeech() {
  if (!speechSupported) return;
  try {
    window.speechSynthesis.cancel();
  } catch (_) {
    /* 忽略：部分浏览器在未发声时调用 cancel 会抛错 */
  }
}

function stopAudio() {
  if (ttsAudio) ttsAudio.pause();
}

function cancelSpeech() {
  ttsRequestId += 1;
  if (ttsController) {
    ttsController.abort();
    ttsController = null;
  }
  stopAudio();
  cancelSystemSpeech();
  updateVoiceStatus();
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* MiMo 返回 pcm16 裸数据，封装成 WAV 才能交给 <audio> 播放 */
function pcm16ToWav(pcm, sampleRate) {
  const buffer = new ArrayBuffer(44 + pcm.length);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, pcm.length, true);
  new Uint8Array(buffer, 44).set(pcm);
  return new Blob([buffer], { type: "audio/wav" });
}

async function requestMimoSpeech(text, signal) {
  const apiKey = ttsApiKey();
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["api-key"] = apiKey;
  const response = await fetch(ttsEndpoint(), {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: ttsModelName(),
      messages: [
        { role: "user", content: ttsVoicePrompt() },
        { role: "assistant", content: text },
      ],
      audio: { format: "pcm16" },
      stream: false,
    }),
    signal,
  });
  if (!response.ok) throw new Error(`MiMo TTS HTTP ${response.status}`);
  const data = await response.json();
  const base64 = data?.choices?.[0]?.message?.audio?.data;
  if (!base64) throw new Error("MiMo TTS 未返回音频");
  const pcm = base64ToBytes(base64);
  if (pcm.length < 2) throw new Error("MiMo TTS 音频为空");
  return pcm16ToWav(pcm, MIMO_TTS_SAMPLE_RATE);
}

function cacheSpeech(text, blob) {
  if (speechCache.size >= MIMO_TTS_CACHE_LIMIT) {
    speechCache.delete(speechCache.keys().next().value);
  }
  speechCache.set(text, blob);
}

function playSpeechBlob(blob) {
  if (!ttsAudio) {
    ttsAudio = new Audio();
    ttsAudio.volume = 0.9;
  }
  ttsAudio.pause();
  if (ttsUrl) URL.revokeObjectURL(ttsUrl);
  ttsUrl = URL.createObjectURL(blob);
  ttsAudio.src = ttsUrl;
  ttsAudio.play().catch(() => {
    /* 首次自动问候可能被浏览器自动播放策略拦截，忽略即可 */
  });
}

function speakWithSystem(text) {
  if (!speechSupported) return;
  try {
    cancelSystemSpeech();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.rate = 1.02;
    utterance.pitch = 1.12;
    utterance.volume = 0.9;
    if (preferredVoice) utterance.voice = preferredVoice;
    window.speechSynthesis.speak(utterance);
  } catch (error) {
    console.warn("系统语音播放失败", error);
  }
}

function speakLine(text, onReady) {
  if (!state.speech || !text) return;
  const requestId = (ttsRequestId += 1);
  if (ttsController) ttsController.abort();
  stopAudio();
  cancelSystemSpeech();

  const play = (fn) => {
    if (onReady) onReady(fn);
    else fn();
  };

  const cached = speechCache.get(text);
  if (cached) {
    updateVoiceStatus();
    play(() => playSpeechBlob(cached));
    return;
  }

  updateVoiceStatus("MiMo 合成中…");
  const controller = new AbortController();
  ttsController = controller;
  const timer = window.setTimeout(() => controller.abort(), MIMO_TTS_TIMEOUT);

  requestMimoSpeech(text, controller.signal)
    .then((blob) => {
      cacheSpeech(text, blob);
      if (requestId !== ttsRequestId || !state.speech) return;
      updateVoiceStatus();
      play(() => playSpeechBlob(blob));
    })
    .catch((error) => {
      if (requestId !== ttsRequestId || !state.speech) return;
      console.warn("MiMo 语音失败，回退系统语音", error);
      updateVoiceStatus(speechSupported ? "系统语音" : "MiMo 语音失败");
      play(() => speakWithSystem(text));
    })
    .finally(() => {
      clearTimeout(timer);
      if (ttsController === controller) ttsController = null;
    });
}

function pickVoiceLine(lines) {
  if (!lines) return null;
  const list = Array.isArray(lines) ? lines : [lines];
  if (list.length === 0) return null;
  return list[Math.floor(Math.random() * list.length)];
}

function initSpeech() {
  refreshVoiceList();
  /* Chrome 的音色列表异步加载，需要监听 voiceschanged 才能拿到中文音色 */
  if (speechSupported) {
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", refreshVoiceList);
    } else {
      window.speechSynthesis.onvoiceschanged = refreshVoiceList;
    }
  }

  if (toggleSpeechEl) {
    /* 开关只控制是否朗读，与浏览器是否支持 WebSpeech 无关（MiMo TTS 可独立工作） */
    toggleSpeechEl.disabled = false;
    toggleSpeechEl.checked = state.speech;
    toggleSpeechEl.addEventListener("change", () => {
      state.speech = toggleSpeechEl.checked;
      if (!state.speech) {
        cancelSpeech();
        /* 关闭语音时，正在等待配音的动画立即开始 */
        if (pendingAnimStart) {
          const start = pendingAnimStart;
          pendingAnimStart = null;
          start();
        }
      }
      updateVoiceStatus();
    });
  }
  updateVoiceStatus();
}

/* 页签切换 */
document.querySelectorAll("#tabs .tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#tabs .tab").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${btn.dataset.tab}`);
    });
  });
});

/* -------------------------------------------------------------------------- */
/* 模型加载                                                                    */
/* -------------------------------------------------------------------------- */

function loadDefaultModel() {
  loadModel("./model.vrm", { name: "model.vrm", defaultModel: true });
}

function guessResourceSize(url) {
  try {
    const absolute = new URL(url, window.location.href).href;
    for (const entry of performance.getEntriesByType("resource")) {
      if (entry.name !== absolute) continue;
      const size = entry.encodedBodySize || entry.transferSize;
      if (size > 0) return size;
    }
  } catch (_) {
    /* 忽略 */
  }
  return null;
}

function loadModel(url, options = {}) {
  const loadId = ++state.loadId;
  showLoading(`正在加载 ${options.name || "模型"}…`);

  loader.load(
    url,
    (gltf) => {
      if (options.revoke) URL.revokeObjectURL(url);
      if (loadId !== state.loadId) {
        try { VRMUtils.deepDispose(gltf.scene); } catch (_) { /* noop */ }
        return;
      }

      const vrm = gltf.userData.vrm;
      if (!vrm) {
        hideLoading();
        toast("该文件不是有效的 VRM 模型");
        return;
      }

      try {
        setupModel(vrm, gltf, { ...options, url });
        hideLoading();
      } catch (err) {
        console.error(err);
        hideLoading();
        toast(`模型初始化失败：${err.message || err}`);
      }
    },
    (event) => {
      if (loadId !== state.loadId) return;
      if (event.total > 0) setLoadingProgress(event.loaded / event.total);
      else loadingTextEl.textContent = `正在加载模型… ${(event.loaded / 1048576).toFixed(1)} MB`;
    },
    (err) => {
      if (loadId !== state.loadId) return;
      console.error(err);
      hideLoading();
      if (options.defaultModel && !state.vrm) {
        // 线上版本因授权限制不包含默认模型（model.vrm 已被 .gitignore 排除）
        toast("页面未内置默认模型（授权限制），请点「切换 VRM 模型」导入自己的 .vrm / .glb 文件");
      } else {
        toast("模型加载失败，请确认文件存在，并通过本地 HTTP 服务打开页面");
      }
    }
  );
}

function loadUserFile(file) {
  if (!/\.(vrm|glb)$/i.test(file.name)) {
    toast("请选择 .vrm 或 .glb 模型文件");
    return;
  }
  const url = URL.createObjectURL(file);
  loadModel(url, { name: file.name, size: file.size, revoke: true });
}

function setupModel(vrm, gltf, options) {
  /* 移除旧模型 */
  if (state.vrm) {
    scene.remove(state.vrm.scene);
    try { VRMUtils.deepDispose(state.vrm.scene); } catch (_) { /* noop */ }
  }
  stopAnimation(false);
  removeDice();

  state.vrm = vrm;
  state.anim = null;
  VRMUtils.rotateVRM0(vrm);

  vrm.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (obj.isSkinnedMesh) obj.frustumCulled = false;
  });
  scene.add(vrm.scene);

  /* 面部皮肤材质：该模型没有 blush 表情，用材质着色模拟脸红 */
  state.faceMaterials = [];
  const seenMaterials = new Set();
  vrm.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const material of materials) {
      if (!material || seenMaterials.has(material)) continue;
      if (!/Face_00_SKIN/i.test(material.name || "")) continue;
      seenMaterials.add(material);
      state.faceMaterials.push({ material, base: material.color.clone() });
    }
  });
  state.blush = 0;
  applyBlush();

  /* 缓存规范化骨骼与 rest 旋转 */
  state.nodes.clear();
  state.restQuats.clear();
  state.humanoidNames = Object.keys(vrm.humanoid?.humanBones || {});

  for (const name of state.humanoidNames) {
    const node = vrm.humanoid.getNormalizedBoneNode(name);
    if (!node) continue;
    state.nodes.set(name, node);
    state.restQuats.set(name, node.quaternion.clone());
  }

  const hips = state.nodes.get("hips");
  if (hips) state.restHipsPos.copy(hips.position);
  else state.restHipsPos.set(0, 0, 0);

  /* 表情 */
  state.exprBase = {};
  state.expressionNames = getExpressionNames(vrm);
  buildExpressionUI();

  /* 姿势 */
  state.pose = { hipsY: 0, bones: defaultPoseBones() };
  state.posture = "stand";
  buildPoseUI();

  /* 先应用一次，保证取尺寸时不是 T-Pose */
  applyPose();
  vrm.update(0);

  /* 模型信息 */
  state.fileName = options.name || "model.vrm";
  state.fileSize = Number.isFinite(options.size) ? options.size : guessResourceSize(options.url);
  state.generator =
    gltf.asset?.generator ||
    gltf.parser?.json?.asset?.generator ||
    "";

  /* 尺寸与相机 */
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const size = box.getSize(new THREE.Vector3());
  state.modelHeight = size.y > 0.1 ? size.y : 1.5;

  /* 模型以包围盒中心对齐原点，保证在画面中居中 */
  const center = box.getCenter(new THREE.Vector3());
  vrm.scene.position.x -= center.x;
  vrm.scene.position.z -= center.z;
  vrm.scene.updateMatrixWorld(true);

  /* 角色整体位移的基准点与偏移归零 */
  state.rootZ = 0;
  state.rootBaseZ = vrm.scene.position.z;
  state.rootX = 0;
  state.rootBaseX = vrm.scene.position.x;
  state.rootRotY = 0;
  state.sleeping = false;
  state.idleTimer = 0;
  state.idleCooldown = 12;

  updateModelInfo(vrm);
  frameModel();

  /* 视线跟随 */
  applyLookAt();

  /* 眨眼计时 */
  state.blink = { next: 2 + Math.random() * 2, start: -1 };

  modelNameEl.textContent = getMetaName(vrm.meta) || state.fileName;

  /* 按时段自动问候一次 */
  const loadedId = state.loadId;
  setTimeout(() => {
    if (state.loadId !== loadedId || !state.vrm || state.anim || state.sleeping) return;
    playAnimation(greetingKey(), { auto: true });
  }, 1600);
}

function getExpressionNames(vrm) {
  const manager = vrm.expressionManager;
  const names = [];
  const expressions = manager?.expressions || [];

  for (const expression of expressions) {
    const name = expression.expressionName;
    if (!name || name === "neutral") continue;
    if (!names.includes(name)) names.push(name);
  }

  if (names.length === 0) {
    const fallback = [
      "happy", "angry", "sad", "relaxed", "surprised",
      "aa", "ih", "ou", "ee", "oh",
      "blink", "blinkLeft", "blinkRight",
    ];
    for (const name of fallback) {
      if (manager?.getExpression(name)) names.push(name);
    }
  }

  return names;
}

/* -------------------------------------------------------------------------- */
/* 模型信息                                                                    */
/* -------------------------------------------------------------------------- */

function getMetaName(meta) {
  if (!meta) return "";
  return meta.metaVersion === "0" ? meta.title || "" : meta.name || "";
}

function getMetaAuthor(meta) {
  if (!meta) return "";
  if (meta.metaVersion === "0") return meta.author || "";
  return Array.isArray(meta.authors) ? meta.authors.join("、") : meta.authors || "";
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatNumber(value) {
  return Number.isFinite(value) ? Math.round(value).toLocaleString("zh-CN") : "—";
}

function updateModelInfo(vrm) {
  const meta = vrm.meta || {};
  const isV0 = meta.metaVersion === "0";
  const name = getMetaName(meta);
  const author = getMetaAuthor(meta);

  document.getElementById("info-title").textContent = name || "未命名模型";
  document.getElementById("info-author").textContent = author ? `作者：${author}` : "作者：未声明";
  document.getElementById("info-avatar").textContent = (name || state.fileName).slice(0, 1).toUpperCase();

  document.getElementById("info-format").textContent = isV0 ? "VRM 0.x" : "VRM 1.0";
  document.getElementById("info-version").textContent = meta.version || "—";
  document.getElementById("info-height").textContent = `${Math.round(state.modelHeight * 100)} cm`;
  document.getElementById("info-bones").textContent = `${state.humanoidNames.length} 根`;
  document.getElementById("info-expressions").textContent = `${state.expressionNames.length} 个`;
  document.getElementById("info-size").textContent = formatBytes(state.fileSize);

  let meshes = 0;
  let vertices = 0;
  let triangles = 0;
  const seenGeometries = new Set();
  const materials = new Set();

  vrm.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    meshes += 1;

    if (obj.geometry && !seenGeometries.has(obj.geometry.uuid)) {
      seenGeometries.add(obj.geometry.uuid);
      const position = obj.geometry.attributes?.position;
      if (position) {
        vertices += position.count;
        const index = obj.geometry.index;
        triangles += index ? index.count / 3 : position.count / 3;
      }
    }

    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const material of list) {
      if (material) materials.add(material.uuid);
    }
  });

  document.getElementById("info-meshes").textContent = `${meshes} 个`;
  document.getElementById("info-vertices").textContent = formatNumber(vertices);
  document.getElementById("info-triangles").textContent = formatNumber(triangles);
  document.getElementById("info-materials").textContent = `${materials.size} 个`;
  document.getElementById("info-generator").textContent = state.generator || "—";

  /* 授权信息 */
  const licenseEl = document.getElementById("info-license");
  licenseEl.innerHTML = "";

  const licenseUrl = meta.licenseUrl || meta.otherLicenseUrl || "";
  if (licenseUrl) {
    const link = document.createElement("a");
    link.href = licenseUrl;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = licenseUrl;
    licenseEl.appendChild(link);
    licenseEl.appendChild(document.createElement("br"));
  }

  const usage = [];
  if (isV0) {
    usage.push(`使用范围：${AVATAR_USAGE_LABELS[meta.allowedUserName] || meta.allowedUserName || "未声明"}`);
    usage.push(`商业用途：${COMMERCIAL_USAGE_LABELS[meta.commercialUses] || meta.commercialUses || "未声明"}`);
    if (meta.licenseName) usage.push(`协议：${meta.licenseName}`);
  } else {
    usage.push(`使用范围：${AVATAR_USAGE_LABELS[meta.avatarPermission] || meta.avatarPermission || "未声明"}`);
    usage.push(`商业用途：${COMMERCIAL_USAGE_LABELS[meta.commercialUsage] || meta.commercialUsage || "未声明"}`);
    usage.push(`修改：${MODIFICATION_LABELS[meta.modification] || meta.modification || "未声明"}`);
  }

  const usageEl = document.createElement("div");
  usageEl.textContent = usage.join(" · ");
  licenseEl.appendChild(usageEl);

  document.getElementById("info-bone-list").textContent = state.humanoidNames.join(" · ") || "—";
}

/* -------------------------------------------------------------------------- */
/* 相机视角                                                                    */
/* -------------------------------------------------------------------------- */

function setView(view) {
  const h = state.modelHeight || 1.5;
  const distance = Math.max(1.4, h * 2.1);
  const eyeY = h * 0.55;
  const targetY = h * 0.5;

  controls.target.set(0, targetY, 0);

  if (view === "side") {
    camera.position.set(distance, eyeY, 0.001);
  } else if (view === "back") {
    camera.position.set(0, eyeY, -distance);
  } else if (view === "close") {
    camera.position.set(0, h * 0.82, h * 0.88);
    controls.target.set(0, h * 0.8, 0);
  } else {
    camera.position.set(0, eyeY, distance);
  }

  controls.update();
}

function frameModel() {
  const h = state.modelHeight || 1.5;
  controls.minDistance = Math.max(0.4, h * 0.4);
  controls.maxDistance = Math.max(3, h * 5);
  setView("front");
}

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => setView(btn.dataset.view));
});

document.getElementById("btn-view-reset").addEventListener("click", () => setView("front"));

autoRotateEl.addEventListener("change", () => {
  controls.autoRotate = autoRotateEl.checked;
});

/* -------------------------------------------------------------------------- */
/* 控制面板与背景                                                              */
/* -------------------------------------------------------------------------- */

/* 面板展开时，把渲染中心向左偏移，让角色位于可视区域（左侧空余部分）中央 */
function updateCameraViewOffset() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const collapsed = panelEl.classList.contains("collapsed");

  if (width > 820 && !collapsed) {
    const shift = Math.round((panelEl.offsetWidth + 16) / 2);
    camera.setViewOffset(width, height, shift, 0, width, height);
  } else {
    camera.clearViewOffset();
  }
}

function setPanelCollapsed(collapsed) {
  panelEl.classList.toggle("collapsed", collapsed);
  panelOpenEl.classList.toggle("show", collapsed);
  updateCameraViewOffset();
}

panelToggleEl.addEventListener("click", () => setPanelCollapsed(true));
panelOpenEl.addEventListener("click", () => setPanelCollapsed(false));

/* 可选背景（图片需放在 assets/ 目录，保持离线可用） */
const BACKGROUNDS = [
  { id: "default", label: "默认", desc: "深色渐变与地面网格", image: null },
  { id: "bedroom", label: "卧室", desc: "暖光卧室 · 木地板", image: "./assets/bg-bedroom.jpg" },
  { id: "livingroom", label: "客厅", desc: "黄昏暖光 · 布艺沙发", image: "./assets/bg-livingroom.jpg" },
  { id: "bathroom", label: "浴室", desc: "烛光浴缸 · 玫瑰蒸汽", image: "./assets/bg-bathroom.jpg" },
  { id: "street", label: "步行街", desc: "黄昏商业街 · 串灯小店", image: "./assets/bg-street.jpg" },
];

function buildBackgroundUI() {
  bgListEl.innerHTML = "";

  for (const bg of BACKGROUNDS) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "bg-card";
    card.dataset.bg = bg.id;

    const thumb = document.createElement("div");
    thumb.className = bg.image ? "bg-thumb" : "bg-thumb none";
    if (bg.image) thumb.style.backgroundImage = `url("${bg.image}")`;

    const label = document.createElement("div");
    label.className = "bg-label";

    const name = document.createElement("span");
    name.textContent = bg.label;
    label.appendChild(name);

    if (bg.image) {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.textContent = "图片";
      label.appendChild(dot);
    }

    const desc = document.createElement("div");
    desc.className = "bg-desc";
    desc.textContent = bg.desc;

    card.appendChild(thumb);
    card.appendChild(label);
    card.appendChild(desc);
    card.addEventListener("click", () => setBackground(bg.id));
    bgListEl.appendChild(card);
  }

  setBackground(state.background);
}

function setBackground(id) {
  const bg = BACKGROUNDS.find((item) => item.id === id) || BACKGROUNDS[0];
  state.background = bg.id;

  if (bg.image) {
    bgLayerEl.style.backgroundImage = `url("${bg.image}")`;
    bgLayerEl.classList.add("visible");
  } else {
    bgLayerEl.style.backgroundImage = "";
    bgLayerEl.classList.remove("visible");
  }

  /* 图片背景自带地面，隐藏网格避免穿帮 */
  grid.visible = !bg.image;

  bgListEl.querySelectorAll(".bg-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.bg === bg.id);
  });
}

/* -------------------------------------------------------------------------- */
/* 表情                                                                        */
/* -------------------------------------------------------------------------- */

/* 情绪组合：表情 + 脸红 + 呼吸速率打包成一键状态 */
const EMOTION_PRESETS = [
  { id: "joy", label: "开心", expr: { happy: 0.85, blink: 0.1 }, blush: 0.15, breath: 1.2 },
  { id: "shy", label: "害羞", expr: { happy: 0.35, blink: 0.3, relaxed: 0.3 }, blush: 0.9, breath: 1.35 },
  { id: "sad", label: "难过", expr: { sad: 0.8, blink: 0.25 }, blush: 0, breath: 0.85 },
  { id: "angry", label: "生气", expr: { angry: 0.75 }, blush: 0.25, breath: 1.3 },
  { id: "calm", label: "放松", expr: { relaxed: 0.8 }, blush: 0, breath: 0.75 },
];

function buildEmotionPresets() {
  emotionPresetsEl.innerHTML = "";

  for (const preset of EMOTION_PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.textContent = preset.label;
    button.dataset.emotion = preset.id;
    button.addEventListener("click", () => {
      applyEmotionPreset(preset);
      toast(`已切换情绪：${preset.label}`);
    });
    emotionPresetsEl.appendChild(button);
  }
}

function applyEmotionPreset(preset) {
  state.exprBase = { ...preset.expr };
  state.blush = preset.blush;
  state.breathRate = preset.breath;
  state.emotionId = preset.id;
  applyBlush();
  syncEmotionUI();
}

function syncEmotionUI() {
  expressionListEl.querySelectorAll("input[data-expr]").forEach((input) => {
    const value = Math.round((state.exprBase[input.dataset.expr] || 0) * 100);
    input.value = String(value);
    const valueEl = input.closest(".slider-row")?.querySelector(".val");
    if (valueEl) valueEl.textContent = `${value}%`;
  });

  const blushInput = expressionListEl.querySelector('input[data-blush="1"]');
  if (blushInput) {
    const value = Math.round(state.blush * 100);
    blushInput.value = String(value);
    const valueEl = blushInput.closest(".slider-row")?.querySelector(".val");
    if (valueEl) valueEl.textContent = `${value}%`;
  }

  emotionPresetsEl.querySelectorAll(".chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.emotion === state.emotionId);
  });
}

function buildExpressionUI() {
  expressionListEl.innerHTML = "";

  if (state.expressionNames.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "该模型没有可用的表情";
    expressionListEl.appendChild(empty);
    appendBlushSlider();
    buildEmotionPresets();
    return;
  }

  for (const name of state.expressionNames) {
    const row = document.createElement("label");
    row.className = "slider-row";

    const head = document.createElement("div");
    head.className = "row-head";

    const label = document.createElement("span");
    label.textContent = EXPRESSION_LABELS[name] || name;

    const valueEl = document.createElement("span");
    valueEl.className = "val";
    valueEl.textContent = "0%";

    head.appendChild(label);
    head.appendChild(valueEl);

    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.step = "1";
    input.value = "0";
    input.dataset.expr = name;
    input.addEventListener("input", () => {
      state.exprBase[name] = Number(input.value) / 100;
      valueEl.textContent = `${input.value}%`;
    });

    row.appendChild(head);
    row.appendChild(input);
    expressionListEl.appendChild(row);
  }

  appendBlushSlider();
  buildEmotionPresets();
}

/* 该模型没有 blush 表情，用面部皮肤材质染色模拟 */
function appendBlushSlider() {
  const row = document.createElement("label");
  row.className = "slider-row";

  const head = document.createElement("div");
  head.className = "row-head";

  const label = document.createElement("span");
  label.textContent = "脸红";

  const valueEl = document.createElement("span");
  valueEl.className = "val";
  valueEl.textContent = "0%";

  head.appendChild(label);
  head.appendChild(valueEl);

  const input = document.createElement("input");
  input.type = "range";
  input.min = "0";
  input.max = "100";
  input.step = "1";
  input.value = "0";
  input.dataset.blush = "1";
  input.addEventListener("input", () => {
    state.blush = Number(input.value) / 100;
    valueEl.textContent = `${input.value}%`;
    applyBlush();
  });

  row.appendChild(head);
  row.appendChild(input);
  expressionListEl.appendChild(row);
}

function resetExpressions() {
  state.exprBase = {};
  state.blush = 0;
  state.breathRate = 1;
  state.emotionId = null;
  applyBlush();
  expressionListEl.querySelectorAll('input[type="range"]').forEach((input) => {
    input.value = "0";
    const valueEl = input.closest(".slider-row")?.querySelector(".val");
    if (valueEl) valueEl.textContent = "0%";
  });
  syncEmotionUI();
}

document.getElementById("btn-reset-expression").addEventListener("click", () => {
  resetExpressions();
  toast("已重置表情");
});

autoBlinkEl.addEventListener("change", () => {
  state.autoBlink = autoBlinkEl.checked;
  state.blink.start = -1;
  state.blink.next = 2 + Math.random() * 2;
});

lookCameraEl.addEventListener("change", () => {
  state.lookAtCamera = lookCameraEl.checked;
  applyLookAt();
});

function applyLookAt() {
  const vrm = state.vrm;
  if (!vrm?.lookAt) return;

  if (state.lookAtCamera) {
    vrm.lookAt.target = camera;
    vrm.lookAt.autoUpdate = true;
  } else {
    vrm.lookAt.autoUpdate = false;
    vrm.lookAt.target = null;
    vrm.lookAt.reset();
  }
}

/* -------------------------------------------------------------------------- */
/* 姿势                                                                        */
/* -------------------------------------------------------------------------- */

const poseSliders = [];

function buildPoseSliders() {
  poseSliders.length = 0;
  poseSlidersEl.innerHTML = "";

  for (const axis of ["x", "y", "z"]) {
    const row = document.createElement("label");
    row.className = "slider-row";

    const head = document.createElement("div");
    head.className = "row-head";

    const label = document.createElement("span");
    label.textContent = `${axis.toUpperCase()} 轴`;

    const valueEl = document.createElement("span");
    valueEl.className = "val";
    valueEl.textContent = "0°";

    head.appendChild(label);
    head.appendChild(valueEl);

    const input = document.createElement("input");
    input.type = "range";
    input.min = "-180";
    input.max = "180";
    input.step = "1";
    input.value = "0";

    input.addEventListener("input", () => {
      const bone = state.selectedBone;
      if (!bone || !state.vrm) return;

      stopAnimation();
      const current = state.pose.bones[bone] || (state.pose.bones[bone] = { x: 0, y: 0, z: 0 });
      current[axis] = Number(input.value);
      valueEl.textContent = `${input.value}°`;
    });

    row.appendChild(head);
    row.appendChild(input);
    poseSlidersEl.appendChild(row);
    poseSliders.push({ axis, input, valueEl });
  }
}

function fillPoseSliders() {
  if (!state.selectedBone) return;
  const rotation = state.pose.bones[state.selectedBone] || ZERO;

  for (const { axis, input, valueEl } of poseSliders) {
    const value = Math.round(rotation[axis] ?? 0);
    input.value = String(value);
    valueEl.textContent = `${value}°`;
  }
}

function buildPoseUI() {
  boneSelectEl.innerHTML = "";
  state.selectedBone = "head";

  let firstAvailable = null;

  for (const group of BONE_GROUPS) {
    const available = group.bones.filter((bone) => state.nodes.has(bone));
    if (available.length === 0) continue;

    const optGroup = document.createElement("optgroup");
    optGroup.label = group.label;

    for (const bone of available) {
      const option = document.createElement("option");
      option.value = bone;
      option.textContent = BONE_LABELS[bone] || bone;
      optGroup.appendChild(option);
      if (!firstAvailable) firstAvailable = bone;
    }

    boneSelectEl.appendChild(optGroup);
  }

  state.selectedBone = state.nodes.has("head") ? "head" : firstAvailable || "hips";
  boneSelectEl.value = state.selectedBone;
  fillPoseSliders();
}

function buildPosePresets() {
  posePresetsEl.innerHTML = "";
  for (const preset of POSE_PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn tiny";
    button.textContent = preset.label;
    button.addEventListener("click", () => {
      stopAnimation(false);
      state.pose = { hipsY: 0, bones: preset.build() };
      state.posture = "stand";
      fillPoseSliders();
    });
    posePresetsEl.appendChild(button);
  }
}

boneSelectEl.addEventListener("change", () => {
  state.selectedBone = boneSelectEl.value;
  fillPoseSliders();
});

document.getElementById("btn-reset-pose").addEventListener("click", () => {
  resetPose();
  toast("已重置姿势");
});

function resetPose() {
  stopAnimation(false);
  removeDice();
  state.pose = { hipsY: 0, bones: defaultPoseBones() };
  state.posture = "stand";
  state.rootZ = 0;
  state.rootX = 0;
  state.rootRotY = 0;
  state.sleeping = false;
  state.idleTimer = 0;
  fillPoseSliders();
}

/* -------------------------------------------------------------------------- */
/* 掷骰子互动                                                                  */
/* -------------------------------------------------------------------------- */

const DICE_SIZE = 0.12;

const DICE_VALUE_NORMALS = {
  1: new THREE.Vector3(1, 0, 0),
  2: new THREE.Vector3(0, 1, 0),
  3: new THREE.Vector3(0, 0, 1),
  4: new THREE.Vector3(0, 0, -1),
  5: new THREE.Vector3(0, -1, 0),
  6: new THREE.Vector3(-1, 0, 0),
};

const DICE_REACTIONS = {
  1: "dance_gesture",
  2: "spin",
  3: "hop",
  4: "run_in_place",
  5: "coquettish",
  6: "laugh_hard",
};

const DICE_PIPS = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]],
};

/* 六个面：局部法线方向与点数，顺序对应 DICE_VALUE_NORMALS */
const DICE_FACES = [
  { value: 1, normal: [1, 0, 0] },
  { value: 6, normal: [-1, 0, 0] },
  { value: 2, normal: [0, 1, 0] },
  { value: 5, normal: [0, -1, 0] },
  { value: 3, normal: [0, 0, 1] },
  { value: 4, normal: [0, 0, -1] },
];

const DICE_CUBE_MATERIAL = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.74,
  roughness: 0.3,
  metalness: 0,
  clearcoat: 0.5,
  clearcoatRoughness: 0.28,
  emissive: 0xffffff,
  emissiveIntensity: 0.16,
});

const dicePipTextures = new Map();
const dicePipMaterials = new Map();

function makeDicePipTexture(value) {
  const size = 256;
  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = size;
  faceCanvas.height = size;
  const ctx = faceCanvas.getContext("2d");
  ctx.clearRect(0, 0, size, size);

  const radius = size * 0.105;
  const offset = size * 0.23;
  for (const [px, py] of DICE_PIPS[value]) {
    const x = size / 2 + px * offset;
    const y = size / 2 + py * offset;
    const gradient = ctx.createRadialGradient(
      x - radius * 0.25,
      y - radius * 0.3,
      radius * 0.15,
      x,
      y,
      radius
    );
    gradient.addColorStop(0, "#ff8a94");
    gradient.addColorStop(0.45, "#e6394e");
    gradient.addColorStop(1, "#b91f33");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(faceCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function getDicePipMaterial(value) {
  if (!dicePipMaterials.has(value)) {
    if (!dicePipTextures.has(value)) {
      dicePipTextures.set(value, makeDicePipTexture(value));
    }
    dicePipMaterials.set(
      value,
      new THREE.MeshStandardMaterial({
        map: dicePipTextures.get(value),
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.35,
        metalness: 0,
        depthWrite: false,
      })
    );
  }
  return dicePipMaterials.get(value);
}

/* 细分立方体后把顶点约束到内盒外的一层球面，得到圆角且保留 UV */
function createRoundedBoxGeometry(size, radius, segments = 6) {
  const geometry = new THREE.BoxGeometry(size, size, size, segments, segments, segments);
  const inner = size / 2 - radius;
  const position = geometry.attributes.position;
  const point = new THREE.Vector3();
  const clamped = new THREE.Vector3();

  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    clamped.set(
      Math.min(inner, Math.max(-inner, point.x)),
      Math.min(inner, Math.max(-inner, point.y)),
      Math.min(inner, Math.max(-inner, point.z))
    );
    point.sub(clamped);
    if (point.lengthSq() > 0) point.normalize().multiplyScalar(radius);
    point.add(clamped);
    position.setXYZ(i, point.x, point.y, point.z);
  }

  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function createDiceMesh() {
  const group = new THREE.Group();

  const cube = new THREE.Mesh(
    createRoundedBoxGeometry(DICE_SIZE, DICE_SIZE * 0.2, 8),
    DICE_CUBE_MATERIAL
  );
  cube.castShadow = true;
  cube.receiveShadow = true;
  group.add(cube);

  const planeGeometry = new THREE.PlaneGeometry(DICE_SIZE * 0.88, DICE_SIZE * 0.88);
  const faceOffset = DICE_SIZE / 2 + 0.002;

  for (const face of DICE_FACES) {
    const plane = new THREE.Mesh(planeGeometry, getDicePipMaterial(face.value));
    plane.position.set(
      face.normal[0] * faceOffset,
      face.normal[1] * faceOffset,
      face.normal[2] * faceOffset
    );
    /* 平面默认朝 +Z，按目标法线旋转 */
    if (face.normal[0] !== 0) plane.rotation.y = face.normal[0] * Math.PI / 2;
    if (face.normal[1] !== 0) plane.rotation.x = -face.normal[1] * Math.PI / 2;
    if (face.normal[2] < 0) plane.rotation.y = Math.PI;
    plane.renderOrder = 1;
    group.add(plane);
  }

  return group;
}

function rollDice() {
  if (!state.vrm) {
    toast("模型还没加载完成");
    return;
  }
  if (state.posture !== "stand") {
    toast("先点击「起身」或「重置姿势」，再掷骰子");
    return;
  }
  if (state.dice) return;

  /* 掷骰子前先停下正在播放的动作，避免一边跑步一边掷骰子 */
  if (state.anim && state.anim.key !== "wake_up") stopAnimation(false);

  const value = 1 + Math.floor(Math.random() * 6);
  const key = DICE_REACTIONS[value];
  const label = ANIMATIONS[key]?.label || "小动作";

  const mesh = createDiceMesh();
  scene.add(mesh);

  /* 抛到角色左侧半空悬浮，避免落在画面底部难以看清 */
  const baseX = state.vrm.scene.position.x;
  const baseZ = state.vrm.scene.position.z;
  const diceX = clampRootX(baseX - 0.55);
  const start = new THREE.Vector3(diceX, 1.3, baseZ + 0.28);
  const end = new THREE.Vector3(diceX, 0.98, baseZ + 0.22);

  mesh.position.copy(start);
  mesh.quaternion.setFromEuler(
    new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI)
  );

  /* 悬浮时把结果面转向镜头（略微上仰），并绕视线微旋，便于读出点数 */
  const viewDir = new THREE.Vector3(0, 0.22, 0.97).normalize();
  const align = new THREE.Quaternion().setFromUnitVectors(DICE_VALUE_NORMALS[value], viewDir);
  const twist = new THREE.Quaternion().setFromAxisAngle(viewDir, (Math.random() - 0.5) * 0.8);
  const target = twist.multiply(align);

  const spin = new THREE.Vector3(
    4 + Math.random() * 3,
    5 + Math.random() * 3,
    4 + Math.random() * 3
  );

  /* 落地瞬间的翻滚姿态，之后从该姿态缓动到正面向上的结果 */
  const tumbleQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(spin.x * 0.85, spin.y * 0.85, spin.z * 0.85)
  );

  state.dice = {
    mesh,
    value,
    key,
    label,
    elapsed: 0,
    start,
    end,
    spin,
    target,
    tumbleQuat,
    revealed: false,
    reacted: false,
  };

  diceResultEl.textContent = "掷出中…";
  btnDiceEl.disabled = true;
}

function updateDice(delta) {
  const dice = state.dice;
  if (!dice) return;

  dice.elapsed += delta;
  const t = dice.elapsed;
  const mesh = dice.mesh;
  const fall = 0.85;
  const alignEnd = 1.45;

  if (t <= fall) {
    const u = t / fall;
    mesh.position.x = dice.start.x + (dice.end.x - dice.start.x) * u;
    mesh.position.z = dice.start.z + (dice.end.z - dice.start.z) * u;
    /* 缓出下落，像被托住一样停在空中 */
    mesh.position.y = dice.start.y + (dice.end.y - dice.start.y) * (u * (2 - u));
    mesh.quaternion.setFromEuler(
      new THREE.Euler(dice.spin.x * t, dice.spin.y * t, dice.spin.z * t)
    );
  } else {
    mesh.position.copy(dice.end);
    mesh.position.y += Math.sin((t - fall) * 2.2) * 0.018;

    const u = smoothstep(Math.min(1, (t - fall) / (alignEnd - fall)));
    mesh.quaternion.copy(dice.tumbleQuat).slerp(dice.target, u);
  }

  if (!dice.revealed && t >= alignEnd) {
    dice.revealed = true;
    const text = `点数 ${dice.value} → ${dice.label}`;
    diceResultEl.textContent = text;
    toast(text);
  }

  if (!dice.reacted && t >= alignEnd + 0.35) {
    dice.reacted = true;
    playAnimation(dice.key, { manual: true });
  }

  if (t >= alignEnd + 1.6) removeDice();
}

function removeDice() {
  const dice = state.dice;
  if (!dice) return;
  scene.remove(dice.mesh);
  dice.mesh.traverse((child) => {
    if (child.isMesh) child.geometry.dispose();
  });
  state.dice = null;
  btnDiceEl.disabled = false;
}

btnDiceEl.addEventListener("click", rollDice);

/* -------------------------------------------------------------------------- */
/* 猜拳互动                                                                    */
/* -------------------------------------------------------------------------- */

const RPS_CHOICES = {
  rock: { label: "石头", anim: "rps_rock" },
  scissors: { label: "剪刀", anim: "rps_scissors" },
  paper: { label: "布", anim: "rps_paper" },
};

const RPS_BEATS = { rock: "scissors", scissors: "paper", paper: "rock" };

let rpsTimer = 0;

function setRpsBusy(busy) {
  rpsChoicesEl.querySelectorAll("button[data-rps]").forEach((button) => {
    button.disabled = busy;
  });
}

function cancelRpsRound() {
  if (!rpsTimer) return;
  clearTimeout(rpsTimer);
  rpsTimer = 0;
  rpsResultEl.textContent = "点击你的手势，和角色猜一局";
  setRpsBusy(false);
}

function rpsVoiceLine(outcome, rivalLabel) {
  if (outcome === "win") return `我出${rivalLabel}，你赢啦，好厉害。`;
  if (outcome === "lose") return `我出${rivalLabel}，这局我赢咯。`;
  return `都是${rivalLabel}，平局，再来一局吧。`;
}

function startRps(playerKey) {
  const player = RPS_CHOICES[playerKey];
  if (!player) return;
  if (!state.vrm) {
    toast("模型还没加载完成");
    return;
  }
  if (state.posture !== "stand") {
    toast("先点击「起身」或「重置姿势」，再猜拳");
    return;
  }

  cancelRpsRound();
  const keys = Object.keys(RPS_CHOICES);
  const rivalKey = keys[Math.floor(Math.random() * keys.length)];
  const rival = RPS_CHOICES[rivalKey];

  if (!playAnimation(rival.anim, { manual: true, silent: true })) return;

  setRpsBusy(true);
  rpsResultEl.textContent = "出拳中…";

  /* 手势动画约 0.6 秒成型，此时再公布结果与台词 */
  rpsTimer = window.setTimeout(() => {
    const outcome =
      RPS_BEATS[playerKey] === rivalKey ? "win" : rivalKey === playerKey ? "draw" : "lose";
    const verdict = outcome === "win" ? "你赢了！" : outcome === "lose" ? "我赢了！" : "平局！";
    const text = `你出${player.label}，我出${rival.label} → ${verdict}`;
    rpsResultEl.textContent = text;
    toast(text);
    speakLine(rpsVoiceLine(outcome, rival.label));

    /* 手势动画播完后恢复按钮 */
    rpsTimer = window.setTimeout(() => {
      rpsTimer = 0;
      setRpsBusy(false);
    }, 1500);
  }, 900);
}

rpsChoicesEl.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-rps]");
  if (!button) return;
  startRps(button.dataset.rps);
});

/* -------------------------------------------------------------------------- */
/* 动画                                                                        */
/* -------------------------------------------------------------------------- */

function buildAnimationUI() {
  animListEl.innerHTML = "";
  let lastGroup = "";

  for (const [key, def] of Object.entries(ANIMATIONS)) {
    const group = def.group || "动画";
    if (group !== lastGroup) {
      const heading = document.createElement("div");
      heading.className = "anim-group";
      heading.textContent = group;
      animListEl.appendChild(heading);
      lastGroup = group;
    }

    const card = document.createElement("button");
    card.type = "button";
    card.className = "anim-card";
    card.dataset.anim = key;

    const title = document.createElement("div");
    title.className = "anim-title";
    title.textContent = def.label;

    if (def.loop) {
      const badge = document.createElement("span");
      badge.className = "anim-badge";
      badge.textContent = "循环";
      title.appendChild(badge);
    }

    const desc = document.createElement("div");
    desc.className = "anim-desc";
    desc.textContent = def.desc;

    card.appendChild(title);
    card.appendChild(desc);
    card.addEventListener("click", () => playAnimation(key, { manual: true }));
    animListEl.appendChild(card);
  }
}

function setActiveAnimation(key) {
  animListEl.querySelectorAll(".anim-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.anim === key);
  });
}

function clearAnimationUI() {
  setActiveAnimation(null);
  animNameEl.textContent = "未播放";
  animProgressEl.style.width = "0%";
}

function requiredPostures(def) {
  if (!def.requires) return null;
  return Array.isArray(def.requires) ? def.requires : [def.requires];
}

function requirementHint(def) {
  const list = requiredPostures(def) || [];
  if (list.includes("crouch")) return "请先点击“下蹲”，再播放“起身”";
  if (list.includes("sit")) return "请先点击“坐下”，再播放该动画";
  if (list.includes("stand")) {
    return state.posture === "sit" ? "当前为坐姿，请先点击“起身”" : "当前已在下蹲状态，请点击“起身”";
  }
  return "当前姿态无法播放该动画";
}

function satisfiesRequirement(def) {
  const list = requiredPostures(def);
  if (!list) return true;
  if (list.includes(state.posture)) return true;
  /* 过渡动画进行中时，允许提前播放下一步 */
  if (state.anim && list.includes(state.anim.def.postureAfter)) return true;
  return false;
}

function playAnimation(key, options = {}) {
  const def = ANIMATIONS[key];
  if (!def || !state.vrm) return false;

  if (options.force !== true) {
    if (!satisfiesRequirement(def)) {
      if (options.manual) toast(requirementHint(def));
      return false;
    }
    /* 自动播放不打断优先级更高或同级的动画 */
    if (options.auto && state.anim && (state.anim.def.priority || 0) >= (def.priority || 0)) {
      return false;
    }
  }

  stopAnimation();
  if (key !== "sleep") state.sleeping = false;

  const bones = {};
  for (const [name, keys] of Object.entries(def.bones)) {
    const copy = keys.map((keyframe) => ({ ...keyframe }));
    if (def.blendFromCurrent && copy.length > 0) {
      const current = state.pose.bones[name] || ZERO;
      copy[0].x = current.x ?? 0;
      copy[0].y = current.y ?? 0;
      copy[0].z = current.z ?? 0;
    }
    bones[name] = copy;
  }

  const hipsY = def.hipsY ? def.hipsY.map((key) => ({ ...key })) : null;
  if (hipsY && def.blendFromCurrent && hipsY.length > 0) {
    hipsY[0].v = state.pose.hipsY;
  }

  const rootZ = def.rootZ ? def.rootZ.map((key) => ({ ...key })) : null;
  if (rootZ && def.blendFromCurrent) {
    /* 启用混合时，rootZ 关键帧视为相对当前站位的位移 */
    for (const key of rootZ) key.v = clampRootZ(key.v + state.rootZ);
  }

  const rootX = def.rootX ? def.rootX.map((key) => ({ ...key })) : null;
  if (rootX && def.blendFromCurrent) {
    for (const key of rootX) key.v = clampRootX(key.v + state.rootX);
  }

  const rootRotY = def.rootRotY ? def.rootRotY.map((key) => ({ ...key })) : null;
  const homeFrom = def.returnHome ? { x: state.rootX, z: state.rootZ } : null;

  const blush = def.blush ? def.blush.map((key) => ({ ...key })) : null;

  const expressions = {};
  for (const [name, keys] of Object.entries(def.expressions || {})) {
    expressions[name] = keys.map((key) => ({ ...key }));
  }

  const anim = {
    key,
    def,
    elapsed: 0,
    bones,
    hipsY,
    rootZ,
    rootX,
    rootRotY,
    homeFrom,
    blush,
    expressions,
    current: {},
    currentHipsY: state.pose.hipsY,
    currentRootZ: state.rootZ,
    currentRootX: state.rootX,
    currentRootRotY: state.rootRotY,
    currentBlush: 0,
    currentExpressions: {},
  };

  const startAnimation = () => {
    if (pendingAnimStart === startAnimation) pendingAnimStart = null;
    state.anim = anim;
    state.blink.start = -1;
    setActiveAnimation(key);
    animNameEl.textContent = def.loop ? `${def.label} · 循环中` : `${def.label} · 播放中`;
    animProgressEl.style.width = "0%";
    state.idleTimer = 0;
  };

  const line = options.silent ? null : pickVoiceLine(def.voice);
  if (line && state.speech) {
    /* 先合成语音，就绪后同一帧启动动画与朗读，避免两者错位 */
    pendingAnimStart = startAnimation;
    animNameEl.textContent = "语音合成中…";
    animProgressEl.style.width = "0%";
    const timer = window.setTimeout(() => {
      if (pendingAnimStart !== startAnimation) return;
      pendingAnimStart = null;
      cancelSpeech();
      startAnimation();
      updateVoiceStatus(speechSupported ? "系统语音" : "MiMo 语音失败");
      speakWithSystem(line);
    }, VOICE_SYNC_TIMEOUT);
    speakLine(line, (playAudio) => {
      if (pendingAnimStart !== startAnimation) return;
      window.clearTimeout(timer);
      startAnimation();
      playAudio();
    });
  } else {
    startAnimation();
  }
  return true;
}

function stopAnimation(persistOverride) {
  /* 切换/停止动画时打断当前台词；自然播完不经过这里，语音会正常播完 */
  const hadPending = pendingAnimStart !== null;
  pendingAnimStart = null;
  cancelSpeech();
  cancelRpsRound();
  const anim = state.anim;
  if (!anim) {
    if (hadPending) clearAnimationUI();
    return;
  }

  const persist = persistOverride === undefined ? anim.def.keepFinal : persistOverride;

  if (persist) {
    for (const [name, rotation] of Object.entries(anim.current)) {
      state.pose.bones[name] = { ...rotation };
    }
    if (typeof anim.currentHipsY === "number") {
      state.pose.hipsY = anim.currentHipsY;
    }
    if (typeof anim.currentRootZ === "number") {
      state.rootZ = clampRootZ(anim.currentRootZ);
    }
    if (typeof anim.currentRootX === "number") {
      state.rootX = clampRootX(anim.currentRootX);
    }
    if (typeof anim.currentRootRotY === "number") {
      state.rootRotY = ((anim.currentRootRotY % 360) + 360) % 360;
    }
    if (anim.def.postureAfter && anim.elapsed > anim.def.duration * 0.5) {
      state.posture = anim.def.postureAfter;
    }
    fillPoseSliders();
  }

  state.anim = null;
  clearAnimationUI();
}

function updateAnimation(delta) {
  const anim = state.anim;
  if (!anim) return;

  anim.elapsed += delta;
  const time = Math.min(anim.elapsed, anim.def.duration);

  anim.current = {};
  for (const [name, keys] of Object.entries(anim.bones)) {
    anim.current[name] = sampleRotations(keys, time);
  }

  if (anim.hipsY) {
    anim.currentHipsY = sampleScalar(anim.hipsY, time);
  }

  if (anim.rootZ) {
    anim.currentRootZ = sampleScalar(anim.rootZ, time);
  }

  if (anim.rootX) {
    anim.currentRootX = sampleScalar(anim.rootX, time);
  }

  if (anim.rootRotY) {
    anim.currentRootRotY = sampleScalar(anim.rootRotY, time);
  }

  if (anim.homeFrom) {
    /* 归位：从当前站位平滑回到原点 */
    const ease = smoothstep(Math.min(1, time / anim.def.duration));
    anim.currentRootX = anim.homeFrom.x * (1 - ease);
    anim.currentRootZ = anim.homeFrom.z * (1 - ease);
    anim.currentRootRotY = 0;
  }

  if (anim.blush) {
    anim.currentBlush = sampleScalar(anim.blush, time);
  }

  anim.currentExpressions = {};
  for (const [name, keys] of Object.entries(anim.expressions)) {
    anim.currentExpressions[name] = sampleScalar(keys, time);
  }

  const progress = Math.min(1, anim.elapsed / anim.def.duration);
  animProgressEl.style.width = `${(progress * 100).toFixed(1)}%`;

  if (anim.elapsed >= anim.def.duration) {
    if (anim.def.loop) {
      anim.elapsed %= anim.def.duration;
    } else {
      finishAnimation();
    }
  }
}

function finishAnimation() {
  const anim = state.anim;
  if (!anim) return;

  if (anim.def.keepFinal) {
    for (const [name, keys] of Object.entries(anim.bones)) {
      const last = keys[keys.length - 1];
      state.pose.bones[name] = { x: last.x, y: last.y, z: last.z };
    }
    if (anim.hipsY) {
      state.pose.hipsY = anim.hipsY[anim.hipsY.length - 1].v;
    }
    if (anim.rootZ) {
      state.rootZ = clampRootZ(anim.rootZ[anim.rootZ.length - 1].v);
    }
    if (anim.rootX) {
      state.rootX = clampRootX(anim.rootX[anim.rootX.length - 1].v);
    }
    if (anim.rootRotY) {
      state.rootRotY = ((anim.rootRotY[anim.rootRotY.length - 1].v % 360) + 360) % 360;
    }
    if (anim.homeFrom) {
      /* 归位动画正常播完，站位与朝向回到原点 */
      state.rootX = 0;
      state.rootZ = 0;
      state.rootRotY = 0;
    }
    if (anim.def.postureAfter) {
      state.posture = anim.def.postureAfter;
    }
    fillPoseSliders();
  }

  state.anim = null;
  clearAnimationUI();
}

function sampleRotations(keys, time) {
  if (keys.length === 0) return { ...ZERO };
  if (time <= keys[0].t) return { x: keys[0].x, y: keys[0].y, z: keys[0].z };

  const last = keys[keys.length - 1];
  if (time >= last.t) return { x: last.x, y: last.y, z: last.z };

  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time < a.t || time > b.t) continue;

    const span = b.t - a.t;
    const raw = span <= 0 ? 1 : (time - a.t) / span;
    const t = smoothstep(Math.min(1, Math.max(0, raw)));

    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    };
  }

  return { x: last.x, y: last.y, z: last.z };
}

function sampleScalar(keys, time) {
  if (!keys || keys.length === 0) return 0;
  if (time <= keys[0].t) return keys[0].v;

  const last = keys[keys.length - 1];
  if (time >= last.t) return last.v;

  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time < a.t || time > b.t) continue;

    const span = b.t - a.t;
    const raw = span <= 0 ? 1 : (time - a.t) / span;
    const t = smoothstep(Math.min(1, Math.max(0, raw)));
    return a.v + (b.v - a.v) * t;
  }

  return last.v;
}

document.getElementById("btn-stop-anim").addEventListener("click", () => {
  if (!state.anim && !pendingAnimStart) {
    toast("当前没有正在播放的动画");
    return;
  }
  stopAnimation();
});

/* -------------------------------------------------------------------------- */
/* 每帧应用姿势与表情                                                          */
/* -------------------------------------------------------------------------- */

function expressionWeight(name) {
  let value = state.exprBase[name] || 0;
  const animated = state.anim?.currentExpressions;
  if (animated && typeof animated[name] === "number") value += animated[name];
  return clamp01(value);
}

let motionTime = 0;

/* 依据当前表情强度，为胸、肩、头叠加呼吸与情绪抖动 */
function computeSecondaryMotion() {
  const t = motionTime;

  const angry = expressionWeight("angry");
  const sad = expressionWeight("sad");
  const happy = expressionWeight("happy");
  const relaxed = expressionWeight("relaxed");
  const surprised = expressionWeight("surprised");

  const breathe = Math.sin(t * 1.5) * 0.55 + Math.sin(t * 0.72 + 1.3) * 0.25;
  const sway = Math.sin(t * 0.85 + 0.6) * 0.35;

  const tremor = angry * (Math.sin(t * 24.5) * 0.9 + Math.sin(t * 37.3) * 0.4);
  const sob = sad * (Math.sin(t * 2.4) * 1.3 + Math.sin(t * 5.2 + 0.8) * 0.3);
  const bounce = happy * (Math.sin(t * 7.2) * 0.9 + Math.sin(t * 3.6 + 0.4) * 0.45);
  const jolt = surprised * Math.sin(t * 19.7) * 0.75;
  const calm = relaxed * Math.sin(t * 1.05 + 0.3) * 0.35;

  const shoulderLift = breathe * 0.4 + bounce * 0.45 + jolt * 0.6 + calm * 0.25;
  const shoulderShake = tremor * 0.85 + jolt * 0.5 + sob * 0.45;

  return {
    spine: { x: breathe * 0.3 + sob * 0.18, y: 0, z: sway * 0.55 + tremor * 0.18 },
    chest: {
      x: breathe * 0.45 + sob * 0.5 + bounce * 0.3,
      y: tremor * 0.2 + jolt * 0.25,
      z: sway * 0.7 + tremor * 0.5 + jolt * 0.35,
    },
    upperChest: { x: breathe * 0.35 + bounce * 0.18, y: 0, z: sway * 0.4 + jolt * 0.2 },
    leftShoulder: { x: 0, y: jolt * 0.2, z: shoulderLift + shoulderShake },
    rightShoulder: { x: 0, y: -jolt * 0.2, z: -(shoulderLift + shoulderShake) },
    neck: { x: -sob * 0.2 + bounce * 0.12, y: 0, z: sway * 0.2 },
    head: {
      x: sob * 0.6 + bounce * 0.22,
      y: 0,
      z: sway * 0.3 + tremor * 0.25 + jolt * 0.35,
    },
  };
}

function applyPose() {
  const vrm = state.vrm;
  if (!vrm) return;

  const anim = state.anim;
  const secondary = computeSecondaryMotion();

  for (const [name, node] of state.nodes) {
    const base = state.pose.bones[name];
    const target = (anim && anim.current[name]) || base || ZERO;
    const extra = secondary[name];

    _euler.set(
      ((target.x ?? 0) + (extra ? extra.x : 0)) * DEG,
      ((target.y ?? 0) + (extra ? extra.y : 0)) * DEG,
      ((target.z ?? 0) + (extra ? extra.z : 0)) * DEG,
      "XYZ"
    );
    _quat.setFromEuler(_euler);

    const rest = state.restQuats.get(name);
    if (rest) node.quaternion.copy(rest).multiply(_quat);
    else node.quaternion.copy(_quat);
  }

  const hips = state.nodes.get("hips");
  if (hips) {
    const offsetY = anim && typeof anim.currentHipsY === "number"
      ? anim.currentHipsY
      : state.pose.hipsY;

    hips.position.copy(state.restHipsPos);
    hips.position.y += offsetY;
  }

  /* 角色整体位移：前后 / 左右 / 转身，限制范围避免走出取景框 */
  const offsetZ = anim && typeof anim.currentRootZ === "number"
    ? anim.currentRootZ
    : state.rootZ;
  const offsetX = anim && typeof anim.currentRootX === "number"
    ? anim.currentRootX
    : state.rootX;
  const rotY = anim && typeof anim.currentRootRotY === "number"
    ? anim.currentRootRotY
    : state.rootRotY;

  vrm.scene.position.z = state.rootBaseZ + clampRootZ(offsetZ);
  vrm.scene.position.x = state.rootBaseX + clampRootX(offsetX);
  vrm.scene.rotation.y = rotY * DEG;
}

function updateAutoBlink(delta) {
  if (!state.autoBlink || !state.vrm) return 0;

  const animatedExpressions = state.anim?.def.expressions;
  if (
    animatedExpressions &&
    (animatedExpressions.blink || animatedExpressions.blinkLeft || animatedExpressions.blinkRight)
  ) {
    return 0;
  }

  if (state.blink.start < 0) {
    state.blink.next -= delta;
    if (state.blink.next <= 0) state.blink.start = 0;
    return 0;
  }

  state.blink.start += delta;
  const duration = 0.16;
  const progress = state.blink.start / duration;

  if (progress >= 1) {
    state.blink.start = -1;
    state.blink.next = 2.4 + Math.random() * 3.6;
    return 0;
  }

  return Math.sin(Math.PI * progress);
}

/* 面部泛红：按强度把面部皮肤材质的基础色向粉红混合 */
function applyBlush(amount = state.blush) {
  const t = clamp01(amount);
  for (const { material, base } of state.faceMaterials) {
    material.color.copy(base).lerp(BLUSH_TINT, t);
  }
}

function applyExpressions(delta) {
  const manager = state.vrm?.expressionManager;
  if (!manager) return;

  const animated = state.anim?.currentExpressions || null;
  const blink = updateAutoBlink(delta);
  const hasBlink = state.expressionNames.includes("blink");

  for (const name of state.expressionNames) {
    let value = state.exprBase[name] || 0;

    if (animated && typeof animated[name] === "number") {
      value += animated[name];
    }

    if (name === "blink") {
      value += blink;
    } else if ((name === "blinkLeft" || name === "blinkRight") && !hasBlink) {
      value += blink;
    }

    manager.setValue(name, clamp01(value));
  }
}

/* -------------------------------------------------------------------------- */
/* 桌面女友：点击互动、空闲调度与时段问候                                       */
/* -------------------------------------------------------------------------- */

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let pressInfo = null;

function markInteraction() {
  state.idleTimer = 0;
  state.idleCooldown = 10 + Math.random() * 8;
  if (state.sleeping) {
    state.sleeping = false;
    playAnimation("wake_up", { force: true });
  }
}

document.addEventListener("pointerdown", markInteraction, { passive: true });

renderer.domElement.addEventListener("pointerdown", (event) => {
  pressInfo = { x: event.clientX, y: event.clientY, at: performance.now() };
});

renderer.domElement.addEventListener("pointerup", (event) => {
  if (!pressInfo) return;
  const moved = Math.hypot(event.clientX - pressInfo.x, event.clientY - pressInfo.y);
  const held = performance.now() - pressInfo.at;
  pressInfo = null;
  if (moved > 8 || held > 700) return;
  handleCanvasClick(event);
});

/* 点击头部 → 摸头反应；点击腰部 → 戳腰反应 */
function handleCanvasClick(event) {
  const vrm = state.vrm;
  if (!vrm || state.anim?.key === "wake_up") return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);

  const hits = raycaster.intersectObject(vrm.scene, true);
  if (hits.length === 0) return;

  const point = hits[0].point;
  const head = state.nodes.get("head");
  const hips = state.nodes.get("hips");
  if (!head || !hips) return;

  const headY = head.matrixWorld.elements[13];
  const hipsY = hips.matrixWorld.elements[13];

  if (point.y > headY - 0.18) {
    playAnimation("head_pat", { force: true });
  } else if (point.y > hipsY - 0.08 && point.y < hipsY + 0.3) {
    playAnimation("poke_waist", { force: true });
  }
}

const IDLE_POOL = ["idle_shift", "idle_hair", "idle_glance"];
const IDLE_SLEEP_AFTER = 120;

/* 空闲时随机播放待机小动作；长时间无操作自动入睡 */
function updateScheduler(delta) {
  if (!state.vrm) return;
  if (state.anim) {
    state.idleTimer = 0;
    return;
  }
  if (state.posture !== "stand") return;

  state.idleTimer += delta;
  state.idleCooldown -= delta;

  if (state.idleTimer >= IDLE_SLEEP_AFTER) {
    state.sleeping = true;
    playAnimation("sleep", { auto: true });
    return;
  }

  if (state.idleCooldown <= 0) {
    state.idleCooldown = 14 + Math.random() * 16;
    const key = IDLE_POOL[Math.floor(Math.random() * IDLE_POOL.length)];
    playAnimation(key, { auto: true });
  }
}

function greetingKey() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "greet_morning";
  if (hour >= 11 && hour < 18) return "greet_afternoon";
  return "greet_night";
}

/* -------------------------------------------------------------------------- */
/* 重置与文件输入                                                              */
/* -------------------------------------------------------------------------- */

document.getElementById("btn-reset-all").addEventListener("click", () => {
  stopAnimation(false);
  removeDice();
  state.pose = { hipsY: 0, bones: defaultPoseBones() };
  state.posture = "stand";
  state.rootZ = 0;
  state.rootX = 0;
  state.rootRotY = 0;
  state.sleeping = false;
  state.idleTimer = 0;
  resetExpressions();
  fillPoseSliders();
  state.blink.start = -1;
  frameModel();
  toast("已重置模型姿势、表情与视角");
});

document.getElementById("btn-open").addEventListener("click", () => {
  fileInputEl.click();
});

fileInputEl.addEventListener("change", () => {
  const file = fileInputEl.files?.[0];
  if (file) loadUserFile(file);
  fileInputEl.value = "";
});

let dragDepth = 0;

window.addEventListener("dragenter", (event) => {
  event.preventDefault();
  dragDepth += 1;
  document.body.classList.add("dragging");
});

window.addEventListener("dragover", (event) => {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
});

window.addEventListener("dragleave", (event) => {
  event.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) document.body.classList.remove("dragging");
});

window.addEventListener("drop", (event) => {
  event.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("dragging");

  const file = event.dataTransfer?.files?.[0];
  if (file) loadUserFile(file);
});

/* -------------------------------------------------------------------------- */
/* 主循环                                                                      */
/* -------------------------------------------------------------------------- */

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);

  if (state.vrm) {
    motionTime += delta * state.breathRate;
    updateAnimation(delta);
    applyPose();
    applyExpressions(delta);
    applyBlush(Math.max(state.blush, state.anim?.currentBlush ?? 0));
    state.vrm.update(delta);
    updateScheduler(delta);
    updateDice(delta);
  }

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateCameraViewOffset();
});

try {
  await loadAnimations();
} catch (error) {
  console.error(error);
  toast("预置动画加载失败，请确认 animations.json 与页面同目录");
}

buildPoseSliders();
buildPosePresets();
buildAnimationUI();
buildBackgroundUI();
initSpeech();
initTtsSettings();
updateCameraViewOffset();
animate();
loadDefaultModel();
