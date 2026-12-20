// Speech models offered in the app. All are OpenAI Whisper checkpoints converted to ONNX
// by the Hugging Face onnx-community and run locally with Transformers.js.
export const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

export const MODELS = [
  {
    id: 'onnx-community/whisper-tiny.en',
    label: 'Fastest (Whisper Tiny, English)',
    help: 'About 40 MB. Quick first pass. Expect more errors with medical vocabulary.',
    multilingual: false,
  },
  {
    id: 'onnx-community/whisper-base.en',
    label: 'Balanced (Whisper Base, English)',
    help: 'About 80 MB. Good default for most Teach-Back recordings.',
    multilingual: false,
    default: true,
  },
  {
    id: 'onnx-community/whisper-small.en',
    label: 'Accurate (Whisper Small, English)',
    help: 'About 250 MB. Noticeably better with anatomy and clinical terms. Slower without a graphics card.',
    multilingual: false,
  },
  {
    id: 'onnx-community/whisper-large-v3-turbo',
    label: 'Most accurate (Whisper Large v3 Turbo)',
    help: 'About 600 MB to 1 GB. Best accuracy. Use with a graphics card (WebGPU); on processor only it is very slow and needs lots of memory.',
    multilingual: true,
  },
];

// Which weight files to load for each device. Smaller quantized files on CPU,
// higher precision encoder on the GPU where it is fast.
export function dtypeFor(modelId, device, hasF16) {
  if (device === 'webgpu') {
    if (modelId.includes('large-v3-turbo')) {
      return { encoder_model: hasF16 ? 'fp16' : 'q4', decoder_model_merged: hasF16 ? 'q4f16' : 'q4' };
    }
    if (modelId.includes('small')) {
      return { encoder_model: hasF16 ? 'fp16' : 'fp32', decoder_model_merged: 'q4' };
    }
    return { encoder_model: 'fp32', decoder_model_merged: 'q4' };
  }
  return { encoder_model: 'q8', decoder_model_merged: 'q8' };
}
