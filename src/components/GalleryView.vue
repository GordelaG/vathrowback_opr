<template>
  <div class="page-container">
    <div class="gallery-header">
      <div>
        <h2 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">
          Galeria de Infográficos — Retrospectiva {{ meta.year }}
        </h2>
        <p style="margin: 4px 0 0; font-size: 13px; color: var(--app-text-muted);">
          Clique em qualquer arte para editar no Estúdio ou exporte em
          {{ format === 'discord' ? '1600×900 (Discord)' : '1080×1920 (Instagram Stories)' }}.
        </p>
      </div>

      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <div class="format-switcher">
          <button class="format-choice" :class="{ selected: format === 'instagram' }" @click="$emit('update:format', 'instagram')">
            Instagram (1080×1920)
          </button>
          <button class="format-choice" :class="{ selected: format === 'discord' }" @click="$emit('update:format', 'discord')">
            Discord (1600×900)
          </button>
        </div>

        <FluxSegmentedControl v-model="dayFilter" size="small">
          <FluxSegmentedControlItem value="all" :label="`Todos (${slides.length})`" />
          <FluxSegmentedControlItem
            v-for="d in dayCounts"
            :key="d.day"
            :value="String(d.day)"
            :label="`Dia ${d.day} (${d.count})`"
          />
        </FluxSegmentedControl>

        <FluxSecondaryButton
          icon-leading="file-zipper"
          :is-loading="exportingZip"
          :label="`ZIP ${format === 'discord' ? 'Discord' : 'Instagram'} (${slides.length})`"
          @click="$emit('export-zip', format)"
        />
        <FluxPrimaryButton
          icon-leading="file-zipper"
          :is-loading="exportingZip"
          :label="`ZIP Completo (${slides.length * 2})`"
          @click="$emit('export-zip', 'both')"
        />
      </div>
    </div>

    <div class="gallery-grid" :class="{ 'is-discord': format === 'discord' }">
      <div v-for="slide in filteredSlides" :key="slide.id" class="gallery-card">
        <a
          :href="slideHref(slide)"
          class="gallery-thumb"
          :class="{ 'is-discord': format === 'discord' }"
          @click="onThumbClick($event, slide.id)"
        >
          <StoryCanvas :slide="slide" :meta="meta" :format="format" />
        </a>
        <div class="gallery-card-footer">
          <div class="gallery-card-meta">
            <div class="gallery-card-title-row">
              <span class="day-pill mono" :class="`day-${slide.scheduleDay}`">Dia {{ slide.scheduleDay }}</span>
              <span class="gallery-card-title">
                {{ String(slide.order).padStart(2, '0') }}. {{ slide.shortLabel }}
              </span>
            </div>
            <span class="gallery-card-sub mono">{{ slideSummaryBadge(slide) }}</span>
          </div>
          <div class="gallery-card-actions">
            <FluxSecondaryButton
              icon-leading="link"
              aria-label="Copiar link direto deste infográfico"
              size="small"
              @click="$emit('copy-link', slide)"
            />
            <FluxSecondaryButton
              icon-leading="download"
              aria-label="Baixar PNG"
              size="small"
              @click="$emit('download-slide', slide)"
            />
          </div>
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
import { slideSummaryBadge } from '@shared/format';
import type { ArtFormat, EditionMeta, InfographicSlide } from '@shared/types';
import StoryCanvas from './StoryCanvas.vue';

const props = defineProps<{
  slides: InfographicSlide[];
  meta: EditionMeta;
  format: ArtFormat;
  exportingZip: boolean;
  slideHref: (slide: InfographicSlide) => string;
}>();

const emit = defineEmits<{
  'select-slide': [id: string];
  'copy-link': [slide: InfographicSlide];
  'download-slide': [slide: InfographicSlide];
  'export-zip': [target: ArtFormat | 'both'];
  'update:format': [format: ArtFormat];
}>();

function onThumbClick(e: MouseEvent, id: string): void {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  emit('select-slide', id);
}

const dayFilter = ref<string>('all');

const dayCounts = computed(() => {
  const map = new Map<number, number>();
  for (const s of props.slides) {
    const d = s.scheduleDay || 1;
    map.set(d, (map.get(d) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([day, count]) => ({ day, count }));
});

const filteredSlides = computed(() => {
  if (dayFilter.value === 'all') return props.slides;
  return props.slides.filter((s) => String(s.scheduleDay) === dayFilter.value);
});
</script>
