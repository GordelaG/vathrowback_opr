<template>
  <div class="page-container">
    <div class="gallery-header">
      <div>
        <h2 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">
          Todas as 15 Artes — Retrospectiva {{ year }}
        </h2>
        <p style="margin: 4px 0 0; font-size: 13px; color: var(--app-text-muted);">
          Clique em qualquer arte para editar no Estúdio ou exporte em
          {{ format === 'discord' ? '1920×1080 (Discord)' : '1080×1920 (Instagram Stories)' }}.
        </p>
      </div>

      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <div class="format-switcher">
          <FluxPrimaryButton
            v-if="format === 'instagram'"
            icon-leading="mobile-screen-button"
            label="Instagram"
            size="small"
            @click="$emit('update:format', 'instagram')"
          />
          <FluxSecondaryButton
            v-else
            icon-leading="mobile-screen-button"
            label="Instagram"
            size="small"
            @click="$emit('update:format', 'instagram')"
          />

          <FluxPrimaryButton
            v-if="format === 'discord'"
            icon-leading="comments"
            label="Discord"
            size="small"
            @click="$emit('update:format', 'discord')"
          />
          <FluxSecondaryButton
            v-else
            icon-leading="comments"
            label="Discord"
            size="small"
            @click="$emit('update:format', 'discord')"
          />
        </div>

        <FluxSegmentedControl v-model="categoryFilter" size="small">
          <FluxSegmentedControlItem value="all" label="Todas (15)" />
          <FluxSegmentedControlItem value="movimentos" label="Movimentos" />
          <FluxSegmentedControlItem value="atc" label="ATC" />
          <FluxSegmentedControlItem value="rotas" label="Rotas" />
          <FluxSegmentedControlItem value="frota" label="Frota" />
          <FluxSegmentedControlItem value="eventos" label="Eventos" />
          <FluxSegmentedControlItem value="equipe" label="Equipe" />
          <FluxSegmentedControlItem value="qualidade" label="Qualidade" />
        </FluxSegmentedControl>

        <FluxPrimaryButton
          icon-leading="file-zipper"
          :is-loading="exportingZip"
          :label="`Exportar ${slides.filter(s=>s.status==='ready').length} cards prontos (.zip)`"
          :disabled="!slides.some(s=>s.status==='ready')"
          @click="$emit('export-zip')"
        />
      </div>
    </div>

    <div class="gallery-grid" :class="{ 'is-discord': format === 'discord' }">
      <div v-for="slide in filteredSlides" :key="slide.id" class="gallery-card">
        <div
          class="gallery-thumb"
          :class="{ 'is-discord': format === 'discord' }"
          @click="$emit('select-slide', slide.id)"
        >
          <StoryCanvas
            :slide="slide"
            :format="format"
            :show-sticker-preview="format === 'instagram' && showStickerPreview"
          />
        </div>
        <div class="gallery-card-footer">
          <div class="gallery-card-meta">
            <span class="gallery-card-title">
              {{ String(slide.order).padStart(2, '0') }}. {{ slide.shortLabel }}
            </span>
            <span class="gallery-card-sub">{{ slide.status === 'pending' ? 'Dados pendentes' : slide.hero }}</span>
          </div>
          <FluxSecondaryButton
            icon-leading="download"
            size="small"
            :disabled="slide.status !== 'ready'"
            @click="$emit('download-slide', slide)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import {
  FluxPrimaryButton,
  FluxSecondaryButton,
  FluxSegmentedControl,
  FluxSegmentedControlItem,
} from '@flux-ui/components';
import type { ArtFormat, StorySlide } from '@shared/types';
import StoryCanvas from './StoryCanvas.vue';

const props = defineProps<{
  slides: StorySlide[];
  year: number;
  format: ArtFormat;
  exportingZip: boolean;
  showStickerPreview: boolean;
}>();

defineEmits<{
  'select-slide': [id: StorySlide['id']];
  'download-slide': [slide: StorySlide];
  'export-zip': [];
  'update:format': [format: ArtFormat];
}>();

const categoryFilter = ref<string>('all');

const filteredSlides = computed(() => {
  if (categoryFilter.value === 'all') return props.slides;
  return props.slides.filter((s) => s.category === categoryFilter.value);
});
</script>
