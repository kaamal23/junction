import type { ImageRequest } from '$lib/core/types';

/**
 * A minimal, curated txt2img graph in ComfyUI's API format.
 *
 * This is what "simple mode" drives. Power users bypass it entirely by
 * importing their own graph. Keep this small and boring on purpose: it is a
 * default, not a framework.
 */
export const DEFAULT_TXT2IMG_GRAPH = {
  '1': {
    class_type: 'CheckpointLoaderSimple',
    inputs: { ckpt_name: 'model.safetensors' }
  },
  '2': {
    class_type: 'CLIPTextEncode',
    inputs: { text: '', clip: ['1', 1] }
  },
  '3': {
    class_type: 'CLIPTextEncode',
    inputs: { text: '', clip: ['1', 1] }
  },
  '4': {
    class_type: 'EmptyLatentImage',
    inputs: { width: 1024, height: 1024, batch_size: 1 }
  },
  '5': {
    class_type: 'KSampler',
    inputs: {
      seed: 0,
      steps: 20,
      cfg: 7,
      sampler_name: 'euler',
      scheduler: 'normal',
      denoise: 1,
      model: ['1', 0],
      positive: ['2', 0],
      negative: ['3', 0],
      latent_image: ['4', 0]
    }
  },
  '6': {
    class_type: 'VAEDecode',
    inputs: { samples: ['5', 0], vae: ['1', 2] }
  },
  '7': {
    class_type: 'SaveImage',
    inputs: { filename_prefix: 'junction', images: ['6', 0] }
  }
} as const;

type Graph = Record<string, { class_type: string; inputs: Record<string, unknown> }>;

/** Patch the curated graph with the simple form's values. */
export function applySimpleParams(graph: unknown, req: ImageRequest): unknown {
  const g = graph as Graph;
  const set = (node: string, key: string, value: unknown) => {
    const n = g[node];
    if (n && value !== undefined) n.inputs[key] = value;
  };

  set('1', 'ckpt_name', req.model);
  set('2', 'text', req.prompt);
  set('3', 'text', req.negativePrompt ?? '');
  set('4', 'width', req.width ?? 1024);
  set('4', 'height', req.height ?? 1024);
  set('5', 'steps', req.steps ?? 20);
  set('5', 'cfg', req.cfgScale ?? 7);
  set('5', 'sampler_name', req.sampler);
  set('5', 'seed', req.seed ?? Math.floor(Math.random() * 2 ** 31));

  return g;
}
