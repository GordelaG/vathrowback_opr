<template>
  <FluxRoot>
    <div class="studio-shell">
      <header class="site-header">
        <div class="header-accent-line" aria-hidden="true" />
        <div class="nav-row">
          <div class="brand-group">
            <img
              class="brand-logo"
              :src="assetUrl(isDark ? 'assets/vatbrz-logo.svg' : 'assets/vatbrz-logo-blue.svg')"
              alt="VATBRZ"
            />
            <span class="dept-pill"><span class="dept-dot" aria-hidden="true" />Operações</span>
          </div>

          <nav class="desktop-nav" aria-label="Navegação do estúdio">
            <button
              class="nav-tab"
              :class="{ 'is-active': activeView === 'studio' }"
              @click="activeView = 'studio'"
            >
              <FluxIcon name="wand-magic-sparkles" :size="14" />
              <span>Estúdio ({{ edition.slides.length }})</span>
            </button>
            <button
              class="nav-tab"
              :class="{ 'is-active': activeView === 'gallery' }"
              @click="activeView = 'gallery'"
            >
              <FluxIcon name="grip" :size="14" />
              <span>Galeria</span>
            </button>
          </nav>

          <div class="nav-actions">
            <FluxSecondaryButton
              icon-leading="floppy-disk"
              :label="dirty ? 'Salvar alterações' : 'Salvar'"
              size="small"
              @click="saveEdition"
            />
            <FluxSecondaryButton
              icon-leading="download"
              label="JSON"
              size="small"
              @click="downloadBackup"
            />
            <FluxSecondaryButton
              icon-leading="upload"
              label="Restaurar"
              size="small"
              @click="jsonInput?.click()"
            />
            <input ref="jsonInput" type="file" accept=".json,application/json" hidden @change="restoreBackup" />
            <button
              class="vat-primary-pill"
              :disabled="exportingZip"
              @click="exportZip('both')"
            >
              <FluxIcon name="file-zipper" :size="14" />
              <span>{{ exportingZip ? 'Gerando ZIP…' : `Baixar ZIP (${edition.slides.length * 2})` }}</span>
            </button>
            <FluxSecondaryButton
              :icon-leading="isDark ? 'sun' : 'moon'"
              :aria-label="isDark ? 'Ativar tema claro' : 'Ativar tema escuro'"
              size="small"
              @click="toggleTheme"
            />
          </div>
        </div>
      </header>

      <!-- Global editable edition metadata strip -->
      <div class="context-strip">
        <div class="edition-meta-bar">
          <span class="eyebrow"><span>Infográficos {{ edition.meta.year }}</span><span>·</span><span>Instagram 1080×1920 & Discord 1600×900</span></span>
          <div class="edition-meta-inputs">
            <label class="meta-inline-field">
              <span>Ano</span>
              <input
                class="meta-mini-input mono"
                type="number"
                min="2000"
                max="2100"
                style="width: 78px;"
                :value="edition.meta.year"
                @input="updateMeta({ year: Number(($event.target as HTMLInputElement).value || 2026) })"
              />
            </label>
            <label class="meta-inline-field">
              <span>Período</span>
              <input
                class="meta-mini-input mono"
                style="width: 210px;"
                :value="edition.meta.periodLabel"
                @input="updateMeta({ periodLabel: ($event.target as HTMLInputElement).value })"
              />
            </label>
            <label class="meta-inline-field">
              <span>Fonte</span>
              <input
                class="meta-mini-input"
                style="width: 146px;"
                :value="edition.meta.sourceLabel"
                @input="updateMeta({ sourceLabel: ($event.target as HTMLInputElement).value })"
              />
            </label>
            <span v-if="dirty" class="unsaved-label">Alterações não salvas</span>
          </div>
        </div>
      </div>

      <main v-if="activeView === 'studio'" class="studio-workspace">
        <div class="slide-rail">
          <FluxPane>
            <FluxPaneHeader
              icon="layer-group"
              :title="`${edition.slides.length} infográficos`"
              subtitle="Edição manual direta"
            />
            <div class="slide-rail-list">
              <button
                v-for="slide in edition.slides"
                :key="slide.id"
                class="slide-item"
                :class="{ 'is-active': slide.id === activeSlide.id }"
                @click="activeSlideId = slide.id"
              >
                <span class="slide-index">{{ String(slide.order).padStart(2, '0') }}</span>
                <div class="slide-item-info">
                  <span class="slide-item-title">{{ slide.shortLabel }}</span>
                  <span class="slide-item-hero mono">{{ slideSummaryBadge(slide) }}</span>
                </div>
              </button>
            </div>
            <FluxPaneFooter>
              <FluxSecondaryButton
                icon-leading="rotate-left"
                label="Resetar padrão 2026"
                size="small"
                @click="resetAllToDefault"
              />
            </FluxPaneFooter>
          </FluxPane>
        </div>

        <section class="stage-column">
          <div class="stage-toolbar">
            <div class="stage-navigation">
              <FluxSecondaryButton
                icon-leading="arrow-left"
                aria-label="Infográfico anterior"
                size="small"
                :disabled="activeIndex <= 0"
                @click="goRelative(-1)"
              />
              <FluxBadge
                color="gray"
                :label="`${String(activeIndex + 1).padStart(2, '0')}/${edition.slides.length}`"
                size="small"
              />
              <FluxSecondaryButton
                icon-leading="arrow-right"
                aria-label="Próximo infográfico"
                size="small"
                :disabled="activeIndex >= edition.slides.length - 1"
                @click="goRelative(1)"
              />
            </div>

            <div class="format-switcher" role="group" aria-label="Formato da arte">
              <button
                class="format-choice"
                :class="{ selected: artFormat === 'instagram' }"
                @click="artFormat = 'instagram'"
              >
                Instagram
              </button>
              <button
                class="format-choice"
                :class="{ selected: artFormat === 'discord' }"
                @click="artFormat = 'discord'"
              >
                Discord
              </button>
            </div>

            <FluxSecondaryButton
              icon-leading="download"
              :label="`Baixar ${slideExportFilename(activeSlide)}`"
              size="small"
              @click="downloadSingleSlide(activeSlide)"
            />
          </div>

          <div v-if="artFormat === 'discord' && showDiscordMockup" class="discord-mockup-shell">
            <div class="discord-mockup-channel"># anuncios-vatbrz</div>
            <div class="discord-mockup-msg">
              <div class="discord-mockup-avatar">
                <img :src="assetUrl('assets/vatbrz-logo.svg')" alt="" />
              </div>
              <div class="discord-mockup-body">
                <div class="discord-mockup-author">
                  VATSIM Brasil <span class="discord-mockup-badge">OFICIAL</span>
                </div>
                <div class="discord-mockup-text">
                  Retrospectiva {{ edition.meta.year }} — {{ activeSlide.shortLabel }}
                </div>
                <div class="discord-mockup-embed">
                  <StoryCanvas :slide="activeSlide" :meta="edition.meta" format="discord" />
                </div>
              </div>
            </div>
          </div>

          <div v-else class="stage-canvas-frame" :class="{ 'is-discord': artFormat === 'discord' }">
            <StoryCanvas
              :slide="activeSlide"
              :meta="edition.meta"
              :format="artFormat"
              :show-safe-zones="artFormat === 'instagram' && showSafeZones"
            />
          </div>

          <div v-if="artFormat === 'instagram'" class="stage-controls-row">
            <label class="toggle-chip">
              <FluxToggle v-model="showSafeZones" />
              <span>Zona segura Stories (1080×1920)</span>
            </label>
          </div>
          <div v-else class="stage-controls-row">
            <label class="toggle-chip">
              <FluxToggle v-model="showDiscordMockup" />
              <span>Simular post no Discord (1600×900)</span>
            </label>
          </div>
        </section>

        <aside class="inspector-column">
          <SlideInspector
            :slide="activeSlide"
            @update="updateSlide"
            @download-slide="downloadSingleSlide"
            @reset-slide="resetSingleSlide"
          />
        </aside>
      </main>

      <GalleryView
        v-else
        :slides="edition.slides"
        :meta="edition.meta"
        :format="artFormat"
        :exporting-zip="exportingZip"
        @update:format="artFormat = $event"
        @select-slide="openSlide"
        @download-slide="downloadSingleSlide"
        @export-zip="exportZip"
      />

      <footer class="site-footer">
        <div class="footer-inner">
          <div class="footer-brand-mark">
            <span>© {{ new Date().getFullYear() }} VATBRZ · Operações · Estúdio Manual de Infográficos</span>
          </div>
          <div class="footer-links">
            <a href="https://vatsim.com.br" target="_blank" rel="noopener noreferrer">Portal VATBRZ</a>
          </div>
        </div>
      </footer>
    </div>
  </FluxRoot>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import JSZip from 'jszip';
import {
  FluxBadge,
  FluxIcon,
  FluxPane,
  FluxPaneFooter,
  FluxPaneHeader,
  FluxRoot,
  FluxSecondaryButton,
  FluxToggle,
  showSnackbar,
} from '@flux-ui/components';
import { createDefaultEdition } from '@shared/defaultEdition';
import { slideExportFilename, slideSummaryBadge } from '@shared/format';
import type { ArtFormat, EditionMeta, InfographicSlide, StudioEdition } from '@shared/types';
import { assetUrl } from '@/lib/assets';
import { clearLocalEdition, loadEditionLocally, parseEditionJson, saveEditionLocally } from '@/lib/editionStorage';
import { preloadInfographicAssets, renderInfographicToBlob } from '@/lib/infographicRenderer';
import StoryCanvas from '@/components/StoryCanvas.vue';
import SlideInspector from '@/components/SlideInspector.vue';
import GalleryView from '@/components/GalleryView.vue';

const params = new URLSearchParams(location.search);
const activeView = ref<'studio' | 'gallery'>(params.get('view') === 'gallery' ? 'gallery' : 'studio');
const edition = ref<StudioEdition>(loadEditionLocally());
const activeSlideId = ref<string>(
  edition.value.slides.some((s) => s.id === params.get('slide'))
    ? (params.get('slide') as string)
    : edition.value.slides[0].id,
);
const artFormat = ref<ArtFormat>(params.get('format') === 'discord' ? 'discord' : 'instagram');
const showSafeZones = ref(false);
const showDiscordMockup = ref(false);
const exportingZip = ref(false);
const dirty = ref(false);
const jsonInput = ref<HTMLInputElement | null>(null);

const isDark = ref(true);
try {
  isDark.value = (params.get('theme') ?? localStorage.getItem('vatbrz_theme')) !== 'light';
} catch {
  // default dark theme
}

function applyTheme(): void {
  document.documentElement.setAttribute('data-theme', isDark.value ? 'dark' : 'light');
  document.documentElement.toggleAttribute('dark', isDark.value);
}

function toggleTheme(): void {
  isDark.value = !isDark.value;
  applyTheme();
  try {
    localStorage.setItem('vatbrz_theme', isDark.value ? 'dark' : 'light');
  } catch {
    // ignore storage limits
  }
}

applyTheme();

const activeIndex = computed(() =>
  Math.max(0, edition.value.slides.findIndex((s) => s.id === activeSlideId.value)),
);
const activeSlide = computed(() => edition.value.slides[activeIndex.value] ?? edition.value.slides[0]);

function goRelative(delta: number): void {
  const next = edition.value.slides[activeIndex.value + delta];
  if (next) activeSlideId.value = next.id;
}

function openSlide(id: string): void {
  activeSlideId.value = id;
  activeView.value = 'studio';
}

function updateMeta(partial: Partial<EditionMeta>): void {
  edition.value = {
    ...edition.value,
    meta: { ...edition.value.meta, ...partial },
  };
  dirty.value = true;
}

function updateSlide(updated: InfographicSlide): void {
  edition.value = {
    ...edition.value,
    slides: edition.value.slides.map((s) => (s.id === updated.id ? updated : s)),
  };
  dirty.value = true;
}

function resetSingleSlide(id: string): void {
  const fresh = createDefaultEdition().slides.find((s) => s.id === id);
  if (!fresh) return;
  updateSlide(fresh);
  showSnackbar({ color: 'info', message: `Infográfico ${String(fresh.order).padStart(2, '0')} restaurado para o padrão.` });
}

function resetAllToDefault(): void {
  clearLocalEdition();
  edition.value = createDefaultEdition();
  activeSlideId.value = edition.value.slides[0].id;
  dirty.value = false;
  showSnackbar({
    color: 'info',
    message: `Todos os ${edition.value.slides.length} infográficos foram restaurados para os dados padrão de 2026.`,
  });
}

function saveEdition(): void {
  try {
    saveEditionLocally(edition.value);
    dirty.value = false;
    showSnackbar({ color: 'success', message: 'Edição salva neste navegador.' });
  } catch (err) {
    showSnackbar({ color: 'danger', message: `Não foi possível salvar: ${String(err)}` });
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function downloadBackup(): void {
  const blob = new Blob([JSON.stringify(edition.value, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `vatbrz-infograficos-${edition.value.meta.year}.json`);
}

async function restoreBackup(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const restored = parseEditionJson(await file.text());
    edition.value = restored;
    activeSlideId.value = restored.slides[0].id;
    saveEditionLocally(restored);
    dirty.value = false;
    showSnackbar({ color: 'success', message: 'Backup restaurado com sucesso.' });
  } catch (err) {
    showSnackbar({ color: 'danger', message: String(err instanceof Error ? err.message : err) });
  }
}

async function downloadSingleSlide(slide: InfographicSlide): Promise<void> {
  try {
    const blob = await renderInfographicToBlob(slide, edition.value.meta, { format: artFormat.value });
    downloadBlob(blob, slideExportFilename(slide));
  } catch (err) {
    showSnackbar({ color: 'danger', message: `Falha ao exportar PNG: ${String(err)}` });
  }
}

async function exportZip(target: ArtFormat | 'both'): Promise<void> {
  if (exportingZip.value) return;
  exportingZip.value = true;
  try {
    const zip = new JSZip();
    const meta = structuredClone(JSON.parse(JSON.stringify(edition.value.meta))) as EditionMeta;
    const slides = structuredClone(JSON.parse(JSON.stringify(edition.value.slides))) as InfographicSlide[];

    if (target === 'both') {
      const igFolder = zip.folder('infografico');
      const dcFolder = zip.folder('infografico_discord');
      for (const slide of slides) {
        const name = slideExportFilename(slide);
        igFolder?.file(name, await renderInfographicToBlob(slide, meta, { format: 'instagram' }));
        dcFolder?.file(name, await renderInfographicToBlob(slide, meta, { format: 'discord' }));
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, `vatbrz-infograficos-${meta.year}-completo.zip`);
      showSnackbar({ color: 'success', message: `${slides.length * 2} infográficos (Instagram + Discord) exportados.` });
    } else {
      for (const slide of slides) {
        zip.file(slideExportFilename(slide), await renderInfographicToBlob(slide, meta, { format: target }));
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const label = target === 'discord' ? 'discord-1600x900' : 'instagram-1080x1920';
      downloadBlob(blob, `vatbrz-infograficos-${meta.year}-${label}.zip`);
      showSnackbar({ color: 'success', message: `${slides.length} infográficos (${label}) exportados.` });
    }
  } catch (err) {
    showSnackbar({ color: 'danger', message: `Falha ao gerar ZIP: ${String(err)}` });
  } finally {
    exportingZip.value = false;
  }
}

function onKeyDown(e: KeyboardEvent): void {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeView.value !== 'studio') return;
  if (e.key === 'ArrowLeft') goRelative(-1);
  if (e.key === 'ArrowRight') goRelative(1);
}

onMounted(() => {
  void preloadInfographicAssets();
  window.addEventListener('keydown', onKeyDown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown);
});
</script>
