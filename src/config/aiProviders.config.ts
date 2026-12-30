import { AiProviderOption } from '../types/parking';

export const AI_PROVIDERS: AiProviderOption[] = [
  {
    id: 'gemini',
    name: 'Google Gemini (gemini-3.5-flash-lite)',
    model: 'gemini-3.5-flash-lite',
    vendor: 'Google',
  },
  {
    id: 'nemotron-ultra',
    name: 'NVIDIA Nemotron Ultra',
    model: 'nvidia/nemotron-3-ultra-550b-a55b',
    vendor: 'NVIDIA',
  },
];
