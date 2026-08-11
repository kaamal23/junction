import { describe, expect, it } from 'vitest';
import { DEFAULT_TXT2IMG_GRAPH, applySimpleParams } from '../lib/adapters/image/comfy-graph';

type Graph = Record<string, { class_type: string; inputs: Record<string, unknown> }>;

describe('applySimpleParams', () => {
  it('patches the curated graph from the simple form', () => {
    const g = applySimpleParams(structuredClone(DEFAULT_TXT2IMG_GRAPH), {
      prompt: 'a neon alley',
      negativePrompt: 'blurry',
      model: 'flux.safetensors',
      width: 768,
      height: 512,
      steps: 30,
      cfgScale: 4.5,
      seed: 42
    }) as Graph;

    expect(g['2']!.inputs.text).toBe('a neon alley');
    expect(g['3']!.inputs.text).toBe('blurry');
    expect(g['1']!.inputs.ckpt_name).toBe('flux.safetensors');
    expect(g['4']!.inputs.width).toBe(768);
    expect(g['5']!.inputs.steps).toBe(30);
    expect(g['5']!.inputs.seed).toBe(42);
  });

  it('never mutates the shared default graph', () => {
    applySimpleParams(structuredClone(DEFAULT_TXT2IMG_GRAPH), { prompt: 'x' });
    expect(DEFAULT_TXT2IMG_GRAPH['2'].inputs.text).toBe('');
  });
});
