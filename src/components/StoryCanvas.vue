<template>
  <canvas ref="canvasRef" :width="dims.width" :height="dims.height" />
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import type { ArtFormat, StorySlide } from '@shared/types';
import { getFormatDimensions, renderStoryToCanvas } from '@/lib/storyRenderer';

const props = withDefaults(
  defineProps<{
    slide: StorySlide;
    format?: ArtFormat;
    showSafeZones?: boolean;
    showStickerPreview?: boolean;
  }>(),
  {
    format: 'instagram',
  },
);

const dims = computed(() => getFormatDimensions(props.format));
const canvasRef = ref<HTMLCanvasElement | null>(null);
let renderToken = 0;

async function draw(): Promise<void> {
  const el = canvasRef.value;
  if (!el) return;
  const token = ++renderToken;
  await renderStoryToCanvas(el, props.slide, {
    format: props.format,
    showSafeZones: props.showSafeZones,
    showStickerPreview: props.showStickerPreview,
  });
  if (token !== renderToken) return;
}

onMounted(() => {
  void draw();
});

watch(
  () => [props.slide, props.format, props.showSafeZones, props.showStickerPreview],
  () => {
    void draw();
  },
  { deep: true },
);
</script>
