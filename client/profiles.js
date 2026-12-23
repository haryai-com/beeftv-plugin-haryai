// HaryAI's models (https://haryai.com/models.json) as a BeefTV model channel.
// Chat, images and Seedance use request formats BeefTV ships: chat-completion
// for chat, openai-image for images (BeefTV sends Seedream in Ark's JSON format
// itself) and volcengine-ark-video for Seedance. HappyWan uses haryai-happywan,
// the protocol this package declares (package.json, beeftv.contributes):
// Alibaba's own DashScope format, which no BeefTV protocol sends for it.

import { SNAPSHOT } from "./models.snapshot.js";

export const CHANNEL_ID = "haryai";
export const CHANNEL_NAME = "HaryAI";
export const BASE_URL = "https://api.haryai.com";
export const MODELS_URL = "https://haryai.com/models.json";
// Names 0.1.0 wrote that no longer exist: a sync takes them off the channel.
const RETIRED_MODEL_IDS = ["dreamina-seedance-2-5-260628-unlock", "dreamina-seedance-2-5-flash-261115-unlock"];

/** The public list, or the one shipped with this version when it can't be read. */
async function loadCatalog() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(MODELS_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(String(res.status));
    const { models } = await res.json();
    if (Array.isArray(models) && models.length) return models;
  } catch {
    // fall through
  }
  return SNAPSHOT;
}

/**
 * The models this key may use. HaryAI's /v1/models gives each model the key
 * may use with its details and the key's own prices (the same fields as the
 * public list), so those are used as they come. Without them (an older
 * gateway) the public list is narrowed to the key's names. A re-sync with the
 * saved key (which the plugin can't read) narrows to the names the channel
 * already has; with neither, or when /v1/models can't be reached, the public
 * list.
 */
export async function loadModels(apiKey, savedIds) {
  const catalog = await loadCatalog();
  let ids = savedIds;
  if (apiKey) {
    let res;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      res = await fetch(`${BASE_URL}/v1/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: controller.signal });
      clearTimeout(timer);
    } catch {
      res = undefined;
    }
    if (res?.status === 401) throw new Error("API Key 无效，请到 HaryAI 账户页复制");
    if (res?.ok) {
      const data = (await res.json().catch(() => ({})))?.data || [];
      const cards = data.filter((m) => m && typeof m.id === "string" && typeof m.kind === "string");
      // The gateway lists in no set order: chat, images, then video, by name.
      const rank = { chat: 0, image: 1, video: 2 };
      if (cards.length) return cards.sort((a, b) => (rank[a.kind] ?? 3) - (rank[b.kind] ?? 3) || a.name.localeCompare(b.name));
      ids = data.map((m) => m?.id);
    }
  }
  if (!Array.isArray(ids)) return catalog;
  const order = new Map(catalog.map((m, i) => [m.id, i]));
  const mine = ids
    .filter((id) => typeof id === "string")
    .map((id) => (order.has(id) ? { ...catalog[order.get(id)], rank: order.get(id) } : null))
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank)
    .map(({ rank, ...m }) => m);
  return mine.length ? mine : catalog;
}

// Seedance's reference limits per request (Volcengine Ark, "创建视频生成任务"),
// from the model's card: 2.5 takes 30 images, 10 videos and 10 audio clips,
// Flash 10 / 5 / 5, 2.0 9 / 3 / 3. A clip runs 2 s up to references.seconds
// (2.5: 30, 2.0: 15), and each kind together at most that.
// A model that takes no reference images (references.image 0, Kling) still
// takes a first and a last frame: BeefTV's image limit for it is those two.
const FRAMES = 2;
const takesReferences = (m) => !m.references || m.references.image > 0 || m.references.video > 0 || m.references.audio > 0;

function seedanceReferences(m) {
  const flash = m.id.includes("flash");
  const max = m.references;
  const seconds = max?.seconds ?? 30;
  return {
    promptMaxChars: 4000,
    minImages: 0,
    maxImages: takesReferences(m) ? (max?.image ?? (flash ? 10 : 30)) : FRAMES,
    maxImageBytes: 30 * 1024 * 1024,
    maxVideos: max?.video ?? (flash ? 5 : 10),
    maxVideoBytes: 200 * 1024 * 1024,
    minVideoDurationSeconds: 2,
    maxVideoDurationSeconds: seconds,
    maxVideoTotalDurationSeconds: seconds,
    minVideoHeight: 480,
    maxAudios: max?.audio ?? (flash ? 5 : 10),
    maxAudioBytes: 15 * 1024 * 1024,
    minAudioDurationSeconds: 2,
    maxAudioDurationSeconds: seconds,
    maxAudioTotalDurationSeconds: seconds,
    maxTotalReferences: 0,
  };
}

export function profileOf(m) {
  if (m.kind === "chat") {
    return {
      model: m.id,
      displayName: m.name,
      capability: "text",
      protocol: "chat-completion",
      authType: "bearer",
      capabilityConfig: {
        version: 1,
        text: {
          references: m.readsImages
            ? { promptMaxChars: 200000, maxImages: 10, maxImageBytes: 10 * 1024 * 1024 }
            : { promptMaxChars: 200000, maxImages: 0, maxImageBytes: 0 },
          streaming: true,
          thinking: true,
        },
      },
    };
  }
  if (m.kind === "image") {
    const profile = { model: m.id, displayName: m.name, capability: "image", protocol: "openai-image", authType: "bearer" };
    // Seedream: no capability config, BeefTV knows its sizes and sends it in
    // Ark's format, where response_format can't be set.
    if (/seedream/i.test(m.id)) return profile;
    // The others (Nano Banana): BeefTV's own openai-image defaults, which it
    // only takes whole, with one change: response_format url. The gateway
    // keeps the image for a day and answers a link, which BeefTV downloads and
    // resumes on its own; inline base64 is a multi-MB answer that is lost when
    // a slow line stalls.
    return { ...profile, capabilityConfig: { version: 1, image: urlImage() } };
  }
  if (m.kind === "video" && m.api === "dashscope") return happywanProfile(m);
  if (m.kind === "video") {
    if (m.api && m.api !== "ark") return null;
    const resolutions = m.resolutions?.length ? m.resolutions : ["480p", "720p"];
    return {
      model: m.id,
      displayName: m.name,
      capability: "video",
      protocol: "volcengine-ark-video",
      authType: "bearer",
      capabilityConfig: {
        version: 1,
        video: {
          references: seedanceReferences(m),
          duration: { selection: "range", min: m.seconds?.min ?? 4, max: m.seconds?.max ?? 15, step: 1, default: 5 },
          ratios: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9", "adaptive"],
          defaultRatio: "16:9",
          resolutions,
          defaultResolution: resolutions.includes("720p") ? "720p" : resolutions[0],
          generateAudio: { supported: m.audio !== "always", default: true },
          watermark: { supported: true, default: false },
          // Draft mode: a 480p draft, then its 1080p final (Seedance 2.5 only).
          draft: { supported: m.draft === true, default: false },
          operations: ["text_to_video", "image_to_video", ...(takesReferences(m) ? ["reference_to_video"] : []), ...(m.draft === true ? ["draft_to_final"] : [])],
          defaultOperation: "text_to_video",
          operationReferences: {
            text_to_video: { maxImages: 0, maxVideos: 0, maxAudios: 0 },
            image_to_video: { minImages: 1, maxImages: FRAMES, maxVideos: 0, maxAudios: 0 },
          },
        },
      },
    };
  }
  return null;
}

/**
 * HappyWan (a model whose card says api dashscope) through haryai-happywan:
 * DashScope's video-synthesis request with input.media, resolution, ratio,
 * audio and watermark, every reference inline (the gateway stores data URLs).
 * A video edit (inpaint) sends reference_task_type edit and duration -1 (the
 * output follows the input video), extend sends extend. Wan 3.0 rides the same
 * protocol but has no reference_task_type (the gateway refuses it), so it gets
 * neither operation: a reference video and the prompt do both.
 */
function happywanProfile(m) {
  const max = m.references || {};
  const seconds = max.seconds ?? 45;
  const tasks = m.id.startsWith("happywan") ? ["inpaint", "extend"] : [];
  const resolutions = m.resolutions?.length ? m.resolutions : ["480p", "720p", "1080p"];
  return {
    model: m.id,
    displayName: m.name,
    capability: "video",
    protocol: "haryai-happywan",
    authType: "bearer",
    capabilityConfig: {
      version: 1,
      video: {
        references: {
          promptMaxChars: 25000,
          minImages: 0,
          maxImages: max.image ?? 50,
          maxImageBytes: 30 * 1024 * 1024,
          maxVideos: max.video ?? 10,
          maxVideoBytes: 100 * 1024 * 1024,
          minVideoDurationSeconds: 2,
          maxVideoDurationSeconds: seconds,
          maxVideoTotalDurationSeconds: seconds,
          minVideoHeight: 240,
          maxAudios: max.audio ?? 10,
          maxAudioBytes: 15 * 1024 * 1024,
          minAudioDurationSeconds: 2,
          maxAudioDurationSeconds: seconds,
          maxAudioTotalDurationSeconds: seconds,
          maxTotalReferences: 0,
        },
        duration: { selection: "range", min: m.seconds?.min ?? 2, max: m.seconds?.max ?? 45, step: 1, default: 5 },
        ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
        defaultRatio: "16:9",
        resolutions,
        defaultResolution: resolutions.includes("720p") ? "720p" : resolutions[0],
        generateAudio: { supported: true, default: true },
        watermark: { supported: true, default: false },
        draft: { supported: false, default: false },
        operations: ["text_to_video", "image_to_video", "reference_to_video", ...tasks],
        defaultOperation: "text_to_video",
        operationReferences: {
          text_to_video: { maxImages: 0, maxVideos: 0, maxAudios: 0 },
          image_to_video: { minImages: 1, maxImages: 2, maxVideos: 0, maxAudios: 0 },
        },
      },
    },
  };
}

/** The channel to write. Models the user added to it by hand are kept. */
export function buildChannel({ apiKey, models, existing }) {
  const profiles = models.map(profileOf).filter(Boolean);
  // Any HaryAI name is ours to write or drop; anything else was added by hand.
  const ours = new Set([...RETIRED_MODEL_IDS, ...SNAPSHOT.map((m) => m.id), ...profiles.map((p) => p.model)]);
  const extraModels = (existing?.models || []).filter((id) => typeof id === "string" && !ours.has(id));
  const extraProfiles = (existing?.modelProfiles || []).filter((p) => p && extraModels.includes(p.model));
  return {
    id: CHANNEL_ID,
    name: CHANNEL_NAME,
    scope: "user",
    baseUrl: BASE_URL,
    apiKey,
    hasApiKey: Boolean(apiKey),
    apiFormat: "openai",
    models: [...profiles.map((p) => p.model), ...extraModels],
    modelProfiles: [...profiles, ...extraProfiles],
  };
}

// BeefTV's default image capability for openai-image (backend/internal/
// modelcatalog/capability_image.go, DefaultImageCapabilityConfig and
// defaultImageSizeValues, read 2026-11-30), with response_format url, and
// without a mask or more than one image per request: Nano Banana takes neither.
function urlImage() {
  return {
    references: { promptMaxChars: 32000, maxImages: 16, maxImageBytes: 30 * 1024 * 1024, maskSupported: false },
    size: {
      parameter: "size",
      values: [
        "auto", "1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "21:9", "9:16",
        "1024x1024", "1360x1024", "1024x1360", "1536x1024", "1024x1536", "1024x1280", "1280x1024", "2048x880", "1824x1024", "1024x1824",
        "2048x2048", "2304x1728", "1728x2304", "2496x1664", "1664x2496", "1792x2240", "2240x1792", "3024x1296", "2560x1440", "1440x2560",
        "2880x2880", "3264x2448", "2448x3264", "3504x2336", "2336x3504", "2560x3200", "3200x2560", "3808x1632", "3840x2160", "2160x3840",
      ],
      default: "1:1",
      allowCustom: true,
    },
    quality: { supported: true, values: ["auto", "low", "medium", "high"], default: "auto" },
    transparentBackground: { supported: true, default: false },
    sequentialGeneration: { supported: false, default: false },
    responseFormat: { supported: true, value: "url" },
    outputFormat: { supported: true },
    maxOutputs: 1,
  };
}
