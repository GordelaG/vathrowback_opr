<template>
  <FluxRoot>
    <div class="studio-shell">
      <!-- VATBRZ Site Header (matches vatbrz_web NavBar) -->
      <header class="site-header">
        <div class="header-accent-line" aria-hidden="true" />
        <div class="nav-row">
          <div class="brand-group">
            <img
              class="brand-logo"
              :src="assetUrl(isDark ? 'assets/vatbrz-logo-yellow.svg' : 'assets/vatbrz-logo-blue.svg')"
              alt="VATBRZ"
            />
            <span class="dept-pill">
              <span class="dept-dot" aria-hidden="true" />
              Operações
            </span>
          </div>

          <nav class="desktop-nav" aria-label="Navegação do estúdio">
            <button
              type="button"
              class="nav-tab"
              :class="{ 'is-active': activeView === 'studio' }"
              @click="activeView = 'studio'"
            >
              <FluxIcon name="wand-magic-sparkles" :size="14" />
              <span>Estúdio (15)</span>
            </button>
            <button
              type="button"
              class="nav-tab"
              :class="{ 'is-active': activeView === 'gallery' }"
              @click="activeView = 'gallery'"
            >
              <FluxIcon name="grip" :size="14" />
              <span>Galeria Geral</span>
            </button>
            <button
              type="button"
              class="nav-tab"
              :class="{ 'is-active': activeView === 'sync' }"
              @click="activeView = 'sync'"
            >
              <FluxIcon name="database" :size="14" />
              <span>StatSim & Dados</span>
            </button>
          </nav>

          <div class="nav-actions">
            <FluxSecondaryButton
              icon-leading="rotate"
              label="Preset 2025"
              size="small"
              @click="load2025Preset"
            />

            <FluxSecondaryButton
              icon-leading="floppy-disk"
              :is-loading="savingEdition"
              label="Salvar"
              size="small"
              @click="saveEdition"
            />

            <button
              type="button"
              class="vat-primary-pill"
              :disabled="exportingZip"
              @click="exportAllZip"
            >
              <FluxIcon name="file-zipper" :size="14" />
              <span>{{ exportingZip ? 'Gerando ZIP...' : `ZIP ${artFormat === 'discord' ? 'Discord' : 'Instagram'} (15)` }}</span>
            </button>

            <FluxSecondaryButton
              :icon-leading="isDark ? 'sun' : 'moon'"
              size="small"
              @click="toggleTheme"
            />
          </div>
        </div>
      </header>

      <!-- Context Strip (vatbrz_web eyebrow style) -->
      <div class="context-strip">
        <span class="eyebrow">
          <span>Retrospectiva {{ state.config.year }}</span>
          <span>·</span>
          <span>Instagram 9:16 & Discord 16:9</span>
        </span>
        <div class="context-meta">
          <span class="mono">{{ periodLabel }}</span>
          <FluxBadge
            :color="runtimeMode === 'backend' ? 'success' : 'info'"
            :label="runtimeMode === 'backend' ? 'API StatSim Conectada' : 'Modo Estático (GitHub Pages)'"
            colored
            size="small"
          />
          <FluxBadge
            :color="state.dataSource === 'statsim' ? 'success' : 'primary'"
            :label="state.dataSource === 'statsim' ? `Dados StatSim ${state.config.year}` : `Preset ${state.config.year}`"
            colored
            size="small"
          />
        </div>
      </div>

      <!-- VIEW 1: 3-Column Studio Editor -->
      <main v-if="activeView === 'studio'" class="studio-workspace">
        <!-- Left Rail: 15 Slides -->
        <div class="slide-rail">
          <FluxPane>
            <FluxPaneHeader
              icon="layer-group"
              title="15 Artes da Retrospectiva"
              subtitle="Use ↑ / ↓ para navegar rapidamente"
            />
            <div class="slide-rail-list">
              <button
                v-for="slide in state.slides"
                :key="slide.id"
                type="button"
                class="slide-item"
                :class="{ 'is-active': slide.id === activeSlideId }"
                @click="activeSlideId = slide.id"
              >
                <span class="slide-index">{{ String(slide.order).padStart(2, '0') }}</span>
                <div class="slide-item-info">
                  <span class="slide-item-title">{{ slide.shortLabel }}</span>
                  <span class="slide-item-hero">{{ slide.hero }}</span>
                </div>
                <span v-if="slide.isEdited" class="edited-dot" title="Editado manualmente" />
              </button>
            </div>
            <FluxPaneFooter>
              <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 8px;">
                <FluxSecondaryButton
                  icon-leading="wand-magic-sparkles"
                  :label="runtimeMode === 'backend' ? 'Recalcular do StatSim' : 'Aplicar Ano/Eventos'"
                  :is-loading="recalculating"
                  size="small"
                  @click="recalculateFromStatsim(state.config, state.eventsSummary)"
                />
              </div>
            </FluxPaneFooter>
          </FluxPane>
        </div>

        <!-- Center Stage: Deterministic Live Preview (Instagram 9:16 & Discord 16:9) -->
        <section class="stage-column">
          <div class="stage-toolbar">
            <div style="display: flex; align-items: center; gap: 6px;">
              <FluxSecondaryButton
                icon-leading="arrow-left"
                size="small"
                :disabled="activeIndex <= 0"
                @click="goRelative(-1)"
              />
              <FluxBadge
                color="gray"
                :label="`Arte ${activeIndex + 1} de ${state.slides.length} • ${artFormat === 'discord' ? '1920×1080' : '1080×1920'} PNG`"
                size="small"
              />
              <FluxSecondaryButton
                icon-leading="arrow-right"
                size="small"
                :disabled="activeIndex >= state.slides.length - 1"
                @click="goRelative(1)"
              />
            </div>

            <!-- Two explicit preview buttons: Instagram vs Discord -->
            <div class="format-switcher" role="group" aria-label="Formato de pré-visualização">
              <FluxPrimaryButton
                v-if="artFormat === 'instagram'"
                icon-leading="mobile-screen-button"
                label="Instagram"
                size="small"
                @click="artFormat = 'instagram'"
              />
              <FluxSecondaryButton
                v-else
                icon-leading="mobile-screen-button"
                label="Instagram"
                size="small"
                @click="artFormat = 'instagram'"
              />

              <FluxPrimaryButton
                v-if="artFormat === 'discord'"
                icon-leading="comments"
                label="Discord"
                size="small"
                @click="artFormat = 'discord'"
              />
              <FluxSecondaryButton
                v-else
                icon-leading="comments"
                label="Discord"
                size="small"
                @click="artFormat = 'discord'"
              />
            </div>

            <div style="display: flex; align-items: center; gap: 8px;">
              <FluxSecondaryButton
                icon-leading="download"
                :label="`Baixar PNG (${artFormat === 'discord' ? 'Discord' : 'Instagram'})`"
                size="small"
                @click="downloadSingleSlide(activeSlide)"
              />
            </div>
          </div>

          <!-- Discord Chat Embed Preview Wrapper (preview-only) -->
          <div v-if="artFormat === 'discord' && showDiscordMockup" class="discord-mockup-shell">
            <div class="discord-mockup-channel">
              <FluxIcon name="hashtag" :size="13" />
              <span>anuncios-vatbrz</span>
              <span style="margin-left: auto; font-weight: 500; font-size: 11px; opacity: 0.7;">
                Simulação de post no Discord (não sai no PNG)
              </span>
            </div>
            <div class="discord-mockup-msg">
              <div class="discord-mockup-avatar">
                <img :src="assetUrl('assets/vatbrz-logo-yellow.svg')" alt="VATBRZ" />
              </div>
              <div class="discord-mockup-body">
                <div class="discord-mockup-author">
                  <span>VATSIM Brasil</span>
                  <span class="discord-mockup-badge">OFICIAL</span>
                  <span class="discord-mockup-time">Hoje às 20:00</span>
                </div>
                <div class="discord-mockup-text">
                  <strong>{{ activeSlide.header }} — {{ activeSlide.hero }}</strong> {{ activeSlide.subtitle.replace(/\n/g, ' ') }}
                </div>
                <div class="discord-mockup-embed">
                  <StoryCanvas :slide="activeSlide" format="discord" />
                </div>
              </div>
            </div>
          </div>

          <!-- Direct Clean Canvas Preview -->
          <div
            v-else
            class="stage-canvas-frame"
            :class="{ 'is-discord': artFormat === 'discord' }"
          >
            <StoryCanvas
              :slide="activeSlide"
              :format="artFormat"
              :show-safe-zones="artFormat === 'instagram' && showSafeZones"
              :show-sticker-preview="artFormat === 'instagram' && showStickerPreview"
            />
          </div>

          <!-- Format-specific Preview Overlays -->
          <div v-if="artFormat === 'instagram'" class="stage-controls-row">
            <label class="toggle-chip">
              <FluxToggle v-model="showSafeZones" />
              <span>Zona segura Stories</span>
            </label>
            <label class="toggle-chip">
              <FluxToggle v-model="showStickerPreview" />
              <span>Simular enquete/adesivo (apenas preview)</span>
            </label>
          </div>
          <div v-else class="stage-controls-row">
            <label class="toggle-chip">
              <FluxToggle v-model="showDiscordMockup" />
              <span>Simular post no canal do Discord (apenas preview)</span>
            </label>
          </div>

          <FluxNotice
            v-if="state.diagnostics && state.diagnostics.warnings.length > 0"
            color="warning"
            title="Aviso sobre cobertura StatSim"
            :message="state.diagnostics.warnings.join(' ')"
            is-fluid
          />
        </section>

        <!-- Right Inspector -->
        <aside class="inspector-column">
          <SlideInspector
            :slide="activeSlide"
            @update="updateSlide"
            @download-slide="downloadSingleSlide"
            @apply-footnote-all="applyFootnoteToAll"
          />
        </aside>
      </main>

      <!-- VIEW 2: 15-Slide Gallery Contact Sheet -->
      <GalleryView
        v-else-if="activeView === 'gallery'"
        :slides="state.slides"
        :year="state.config.year"
        :format="artFormat"
        :exporting-zip="exportingZip"
        :show-sticker-preview="showStickerPreview"
        @update:format="(f) => (artFormat = f)"
        @select-slide="openSlideInStudio"
        @download-slide="downloadSingleSlide"
        @export-zip="exportAllZip"
      />

      <!-- VIEW 3: StatSim Sync & Events -->
      <DataSyncView
        v-else
        :config="state.config"
        :events-summary="state.eventsSummary"
        :recalculating="recalculating"
        :runtime-mode="runtimeMode"
        :current-state="state"
        @recalculate="recalculateFromStatsim"
        @import-state="applyImportedState"
        @mode-changed="(m) => (runtimeMode = m)"
      />

      <!-- VATBRZ Institutional Footer (matches vatbrz_web Footer) -->
      <footer class="site-footer">
        <div class="footer-inner">
          <div class="footer-brand-mark">
            <img :src="assetUrl('assets/vatbrz-logo-yellow.svg')" alt="VATBRZ" class="footer-logo" />
            <img :src="assetUrl('assets/flag-brasil.svg')" alt="" class="brazil-flag" aria-hidden="true" />
            <span class="footer-copy">
              © {{ new Date().getFullYear() }} VATBRZ · Departamento de Operações · Fonte de dados: StatSim
            </span>
          </div>
          <div class="footer-links">
            <a href="https://vatsim.com.br" target="_blank" rel="noopener noreferrer">Portal VATBRZ</a>
            <a href="https://statsim.net/api-keys" target="_blank" rel="noopener noreferrer">StatSim API Keys</a>
            <a href="https://github.com/vatsim-brasil" target="_blank" rel="noopener noreferrer">GitHub</a>
          </div>
        </div>
      </footer>
    </div>
  </FluxRoot>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import JSZip from 'jszip';
import {
  FluxBadge,
  FluxIcon,
  FluxNotice,
  FluxPane,
  FluxPaneFooter,
  FluxPaneHeader,
  FluxPrimaryButton,
  FluxRoot,
  FluxSecondaryButton,
  FluxToggle,
  showSnackbar,
} from '@flux-ui/components';
import type { ArtFormat, EventSummaryManual, PeriodConfig, RetrospectivaState, SlideId, StorySlide } from '@shared/types';
import { createPreset2025State } from '@shared/preset2025';
import { api, type RuntimeMode } from '@/lib/api';
import { assetUrl } from '@/lib/assets';
import { preloadStoryAssets, renderSlideToBlob, slideFilename } from '@/lib/storyRenderer';
import StoryCanvas from '@/components/StoryCanvas.vue';
import SlideInspector from '@/components/SlideInspector.vue';
import GalleryView from '@/components/GalleryView.vue';
import DataSyncView from '@/components/DataSyncView.vue';

const params = new URLSearchParams(window.location.search);
const initialViewParam = params.get('view');
const initialSlideParam = params.get('slide') as SlideId | null;
const initialFormatParam = params.get('format');
const initialThemeParam = params.get('theme');

const activeView = ref<'studio' | 'gallery' | 'sync'>(
  initialViewParam === 'gallery' || initialViewParam === 'sync' ? initialViewParam : 'studio',
);
const artFormat = ref<ArtFormat>(initialFormatParam === 'discord' ? 'discord' : 'instagram');
const runtimeMode = ref<RuntimeMode>('static');
const state = ref<RetrospectivaState>(createPreset2025State());
const activeSlideId = ref<SlideId>(
  initialSlideParam && state.value.slides.some((s) => s.id === initialSlideParam)
    ? initialSlideParam
    : 'top-airports-growth',
);

const showSafeZones = ref(false);
const showStickerPreview = ref(false);
const showDiscordMockup = ref(false);
const exportingZip = ref(false);
const savingEdition = ref(false);
const recalculating = ref(false);

const savedTheme = (() => {
  if (initialThemeParam === 'light' || initialThemeParam === 'dark') return initialThemeParam;
  try {
    return localStorage.getItem('vatbrz_theme') || 'dark';
  } catch {
    return 'dark';
  }
})();
const isDark = ref(savedTheme !== 'light');

function applyTheme(dark: boolean): void {
  if (dark) {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.setAttribute('dark', 'dark');
  } else {
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.removeAttribute('dark');
  }
  try {
    localStorage.setItem('vatbrz_theme', dark ? 'dark' : 'light');
  } catch {
    // ignore
  }
}

applyTheme(isDark.value);

const activeIndex = computed(() =>
  Math.max(0, state.value.slides.findIndex((s) => s.id === activeSlideId.value)),
);

const activeSlide = computed<StorySlide>(
  () => state.value.slides[activeIndex.value] ?? state.value.slides[0],
);

const periodLabel = computed(() => {
  const c = state.value.config;
  const sd = c.startDay === 1 ? '1º' : String(c.startDay);
  const ed = c.endDay === 1 ? '1º' : String(c.endDay);
  return `${sd}/${c.startMonth} a ${ed}/${c.endMonth} (${c.previousYear} vs ${c.year})`;
});

function toggleTheme(): void {
  isDark.value = !isDark.value;
  applyTheme(isDark.value);
}

function goRelative(delta: number): void {
  const next = activeIndex.value + delta;
  if (next >= 0 && next < state.value.slides.length) {
    activeSlideId.value = state.value.slides[next].id;
  }
}

function openSlideInStudio(id: SlideId): void {
  activeSlideId.value = id;
  activeView.value = 'studio';
}

function updateSlide(updated: StorySlide): void {
  const idx = state.value.slides.findIndex((s) => s.id === updated.id);
  if (idx === -1) return;
  const next = [...state.value.slides];
  next[idx] = updated;
  state.value = {
    ...state.value,
    slides: next,
  };
}

function applyFootnoteToAll(footnote: string): void {
  state.value = {
    ...state.value,
    slides: state.value.slides.map((s) => ({ ...s, footnote, isEdited: true })),
  };
  showSnackbar({ color: 'success', message: 'Rodapé aplicado a todas as 15 artes.' });
}

function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function downloadSingleSlide(slide: StorySlide): Promise<void> {
  try {
    const fmt = artFormat.value;
    const blob = await renderSlideToBlob(slide, {
      format: fmt,
      showSafeZones: false,
      showStickerPreview: false,
    });
    const filename = slideFilename(slide, state.value.config.year, fmt);
    triggerDownloadBlob(blob, filename);
    showSnackbar({ color: 'success', message: `PNG exportado: ${filename}` });
  } catch (err) {
    showSnackbar({ color: 'danger', message: `Erro ao exportar PNG: ${String(err)}` });
  }
}

async function exportAllZip(): Promise<void> {
  exportingZip.value = true;
  try {
    const zip = new JSZip();
    const year = state.value.config.year;
    const fmt = artFormat.value;
    for (const slide of state.value.slides) {
      const blob = await renderSlideToBlob(slide, {
        format: fmt,
        showSafeZones: false,
        showStickerPreview: false,
      });
      zip.file(slideFilename(slide, year, fmt), blob);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const suffix = fmt === 'discord' ? 'discord-15-posts' : 'instagram-15-stories';
    triggerDownloadBlob(zipBlob, `vatbrz-retrospectiva-${year}-${suffix}.zip`);
    showSnackbar({
      color: 'success',
      message: `Pacote ZIP (${fmt === 'discord' ? 'Discord 1920×1080' : 'Instagram 1080×1920'}) gerado com as 15 artes!`,
    });
  } catch (err) {
    showSnackbar({ color: 'danger', message: `Erro ao gerar ZIP: ${String(err)}` });
  } finally {
    exportingZip.value = false;
  }
}

async function saveEdition(): Promise<void> {
  savingEdition.value = true;
  try {
    await api.saveRetrospectiva(state.value);
    showSnackbar({
      color: 'success',
      message:
        runtimeMode.value === 'backend'
          ? `Edição ${state.value.config.year} salva no SQLite e no navegador!`
          : `Edição ${state.value.config.year} salva localmente no navegador!`,
    });
  } catch (err) {
    showSnackbar({ color: 'danger', message: `Erro ao salvar: ${String(err)}` });
  } finally {
    savingEdition.value = false;
  }
}

async function load2025Preset(): Promise<void> {
  try {
    state.value = await api.loadPreset2025();
    activeView.value = 'studio';
    showSnackbar({ color: 'info', message: 'Preset oficial de referência 2025 carregado (15 artes).' });
  } catch {
    state.value = createPreset2025State();
  }
}

async function applyImportedState(imported: RetrospectivaState): Promise<void> {
  state.value = imported;
  await api.saveRetrospectiva(imported);
  activeView.value = 'studio';
  showSnackbar({
    color: 'success',
    message: `Snapshot Retrospectiva ${imported.config.year} importado com sucesso (15 artes)!`,
  });
}

async function recalculateFromStatsim(config: PeriodConfig, eventsSummary: EventSummaryManual): Promise<void> {
  recalculating.value = true;
  try {
    state.value = await api.recalculate(config, eventsSummary, state.value);
    activeView.value = 'studio';
    if (runtimeMode.value === 'static') {
      showSnackbar({
        color: 'success',
        message: `Cabeçalhos, rodapés e slides de eventos atualizados para ${config.year} (modo estático).`,
      });
    } else {
      const warnCount = state.value.diagnostics?.warnings.length ?? 0;
      showSnackbar({
        color: warnCount > 0 ? 'warning' : 'success',
        message:
          warnCount > 0
            ? `15 artes recalculadas (${config.year}), mas faltam dias sincronizados no StatSim.`
            : `Todas as 15 artes de ${config.year} foram recalculadas direto do StatSim!`,
      });
    }
  } catch (err) {
    showSnackbar({ color: 'danger', message: `Erro ao recalcular: ${String(err)}` });
  } finally {
    recalculating.value = false;
  }
}

function onKeyDown(e: KeyboardEvent): void {
  if (activeView.value !== 'studio') return;
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
    e.preventDefault();
    goRelative(1);
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
    e.preventDefault();
    goRelative(-1);
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onKeyDown);
  await preloadStoryAssets();
  runtimeMode.value = await api.detectMode();
  try {
    state.value = await api.getRetrospectiva();
  } catch {
    // Keep preset if loading fails
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown);
});
</script>
