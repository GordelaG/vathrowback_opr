<template>
  <canvas
    ref="canvasRef"
    :width="dims.width"
    :height="dims.height"
    class="story-canvas"
    :class="{ 'is-discord': format === 'discord' }"
  />
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import type { ArtFormat, EditionMeta, InfographicSlide } from '@shared/types';
import { getFormatDimensions, renderInfographicToCanvas } from '@/lib/infographicRenderer';

const props = withDefaults(
  defineProps<{
    slide: InfographicSlide;
    meta: EditionMeta;
    format?: ArtFormat;
    showSafeZones?: boolean;
  }>(),
  {
    format: 'instagram',
    showSafeZones: false,
  },
);

const canvasRef = ref<HTMLCanvasElement | null>(null);
const dims = computed(() => getFormatDimensions(props.format));

let renderSeq = 0;

async function repaint(): Promise<void> {
  const el = canvasRef.value;
  if (!el) return;
  const seq = ++renderSeq;
  await renderInfographicToCanvas(el, props.slide, props.meta, {
    format: props.format,
    showSafeZones: props.showSafeZones,
  });
  if (seq !== renderSeq) return;
}

onMounted(() => {
  void repaint();
});

watch(
  () => [props.slide, props.meta, props.format, props.showSafeZones],
  () => {
    void repaint();
  },
  { deep: true },
);
</script>

<style scoped>
.story-canvas {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 9 / 16;
  border-radius: 14px;
  background: #050a2d;
}

.story-canvas.is-discord {
  aspect-ratio: 16 / 9;
  border-radius: 12px;
}
</style>
