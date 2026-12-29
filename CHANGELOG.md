# Changelog

## 0.6.9

- Seedance 2.6 Flash Unlock (`dreamina-seedance-2-6-flash-261215`) at 480p in
  the fallback model list, beside 720p and 1080p.

## 0.6.8

- Seedance 2.6 Flash (`doubao-seedance-2-6-flash-261215`) in the fallback
  model list: 480p, 720p and 1080p, 4 to 30 seconds.

## 0.6.7

- Kimi K3.1 Pro (`kimi-k3.1-pro`) in the fallback model list; it can read
  images.

## 0.6.6

- Seedance 2.6 Flash Unlock (`dreamina-seedance-2-6-flash-261215`) in the
  fallback model list: 720p and 1080p, 4 to 30 seconds.

## 0.6.5

- Wan 3.0 (`wan3.0-video`) and GPT-6.3 Astra (`gpt-6.3-astra`) in the
  fallback model list. Wan 3.0 takes text, images, first and last frames and
  reference videos, 2 to 30 seconds; to edit or extend a video, use it as a
  reference video and say how in the prompt.

## 0.6.4

- Claude Opus 5.6 (`claude-opus-5-6`) and Claude Sonnet 5.6
  (`claude-sonnet-5-6`) in the fallback model list.

## 0.6.3

- Seedance 2.6 (`doubao-seedance-2-6-261215`) and Seedance 2.6 Unlock
  (`dreamina-seedance-2-6-261215`) in the fallback model list: 720p and
  1080p, 4 to 30 seconds, no draft.

## 0.6.2

- HappyWan Unlock (`happywan-unlock`): HappyWan with fewer content limits,
  in the fallback model list beside HappyWan.

## 0.6.1

- Kling 4.5 Preview's card now says it takes no reference images
  (`references.image` 0; HaryAI refuses `reference_image` on Kling). A model
  that takes no reference images keeps an image limit of two, its first and
  last frames, and is offered without reference-to-video (decided from the
  card, not the model name).

## 0.5.1

- HappyWan no longer sends `parameters.seed`: Alibaba's HappyWan API
  reference doesn't document it, and HaryAI refuses any field it doesn't
  document (`seed` set in the provider options of 0.5.0 gets a 400). The
  request carries only `input.prompt`, `input.media` and the documented
  parameters.

## 0.5.0

- HappyWan runs on the plugin's own protocol, `haryai-happywan` (declared in
  `package.json`, `beeftv.contributes.providers`): Alibaba's DashScope format
  (`input.media`, `resolution`, `ratio`, `duration`, `audio`, `watermark`,
  `reference_task_type`), polled at `/api/v1/tasks/{id}`. OpenAI's
  `/v1/videos` is no longer used: HaryAI is dropping it.
- HappyWan in BeefTV now offers 480P, 720P and 1080P, the adaptive ratio,
  sound and watermark switches, video edit (inpaint, sent as
  `reference_task_type` edit with duration -1) and extend. References go
  inline; HaryAI stores them, so BeefTV needs no public URLs.
- Seedance, image and chat models are unchanged.
