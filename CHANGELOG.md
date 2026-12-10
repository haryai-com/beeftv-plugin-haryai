# Changelog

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
