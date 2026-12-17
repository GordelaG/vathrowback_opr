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
              @click="switchView('studio')"
            >
              <FluxIcon name="wand-magic-sparkles" :size="14" />
              <span>Estúdio ({{ edition.slides.length }})</span>
            </button>
            <button
              class="nav-tab"
              :class="{ 'is-active': activeView === 'gallery' }"
              @click="switchView('gallery')"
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
              subtitle="Cronograma Dia 1 ao Dia 5"
            />
            <div class="slide-rail-list">
              <template v-for="group in slidesByDay" :key="group.day">
                <div class="day-group-header" :class="`day-${group.day}`">
                  <span class="day-group-tag mono">DIA {{ group.day }}</span>
                  <span class="day-group-name">{{ group.label }}</span>
                </div>
                <a
                  v-for="slide in group.slides"
                  :key="slide.id"
                  :href="slideDirectHref(slide)"
                  class="slide-item"
                  :class="{ 'is-active': slide.id === activeSlide.id }"
                  :aria-current="slide.id === activeSlide.id ? 'page' : undefined"
                  @click="onSlideLinkClick($event, slide.id)"
                >
                  <span class="slide-index">{{ String(slide.order).padStart(2, '0') }}</span>
                  <div class="slide-item-info">
                    <div class="slide-item-top">
                      <span class="slide-item-title">{{ slide.shortLabel }}</span>
                      <span class="day-pill mono" :class="`day-${slide.scheduleDay}`">D{{ slide.scheduleDay }}</span>
                    </div>
                    <span class="slide-item-hero mono">{{ slideSummaryBadge(slide) }}</span>
                  </div>
                </a>
              </template>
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
              <span class="day-pill is-stage mono" :class="`day-${activeSlide.scheduleDay}`">
                Dia {{ activeSlide.scheduleDay }}
              </span>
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
                @click="setFormat('instagram')"
              >
                Instagram
              </button>
              <button
                class="format-choice"
                :class="{ selected: artFormat === 'discord' }"
                @click="setFormat('discord')"
              >
                Discord
              </button>
            </div>

            <div class="stage-export-actions">
              <FluxSecondaryButton
                icon-leading="link"
                label="Copiar link"
                size="small"
                @click="copySlideLink(activeSlide)"
              />
              <FluxSecondaryButton
                icon-leading="download"
                :label="`Baixar ${String(activeSlide.order).padStart(2, '0')}.png`"
                :title="slideExportFilename(activeSlide)"
                size="small"
                @click="downloadSingleSlide(activeSlide)"
              />
            </div>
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
        :slide-href="slideDirectHref"
        @update:format="setFormat"
        @select-slide="openSlide"
        @copy-link="copySlideLink"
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
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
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
import { buildStudioUrl, copyTextToClipboard, resolveRouteFromUrl } from '@/lib/slideLinks';
import StoryCanvas from '@/components/StoryCanvas.vue';
import SlideInspector from '@/components/SlideInspector.vue';
import GalleryView from '@/components/GalleryView.vue';

const edition = ref<StudioEdition>(loadEditionLocally());
const initialRoute = resolveRouteFromUrl(edition.value.slides, location.search, location.hash);
const params = new URLSearchParams(location.search);
const activeView = ref<'studio' | 'gallery'>(initialRoute.view);
const activeSlideId = ref<string>(initialRoute.slideId);
const artFormat = ref<ArtFormat>(initialRoute.format);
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

const slidesByDay = computed(() => {
  const groups: Array<{ day: number; label: string; slides: InfographicSlide[] }> = [];
  for (const slide of edition.value.slides) {
    const day = slide.scheduleDay || 1;
    let group = groups.find((g) => g.day === day);
    if (!group) {
      group = { day, label: slide.scheduleLabel || `Dia ${day}`, slides: [] };
      groups.push(group);
    }
    group.slides.push(slide);
  }
  return groups.sort((a, b) => a.day - b.day);
});

function slideDirectHref(slide: InfographicSlide, format: ArtFormat = artFormat.value): string {
  return buildStudioUrl(window.location.href, {
    view: 'studio',
    slide,
    format,
    preserveTheme: false,
  });
}

function syncBrowserUrl(mode: 'push' | 'replace' = 'replace'): void {
  const nextUrl = buildStudioUrl(window.location.href, {
    view: activeView.value,
    slide: activeSlide.value,
    format: artFormat.value,
    preserveTheme: true,
  });
  if (nextUrl !== window.location.href) {
    if (mode === 'push') {
      window.history.pushState(null, '', nextUrl);
    } else {
      window.history.replaceState(null, '', nextUrl);
    }
  }
  updateDocumentTitle();
}

function updateDocumentTitle(): void {
  if (activeView.value === 'gallery') {
    document.title = `Galeria · VATBRZ Infográficos ${edition.value.meta.year}`;
  } else {
    const num = String(activeSlide.value.order).padStart(2, '0');
    document.title = `${num} · ${activeSlide.value.shortLabel} · VATBRZ ${edition.value.meta.year}`;
  }
}

function selectSlide(id: string): void {
  activeSlideId.value = id;
  activeView.value = 'studio';
  syncBrowserUrl('push');
}

function onSlideLinkClick(e: MouseEvent, id: string): void {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  selectSlide(id);
}

function switchView(view: 'studio' | 'gallery'): void {
  activeView.value = view;
  syncBrowserUrl('push');
}

function setFormat(format: ArtFormat): void {
  artFormat.value = format;
  syncBrowserUrl('replace');
}

function goRelative(delta: number): void {
  const next = edition.value.slides[activeIndex.value + delta];
  if (next) selectSlide(next.id);
}

function openSlide(id: string): void {
  selectSlide(id);
}

async function copySlideLink(slide: InfographicSlide): Promise<void> {
  const url = slideDirectHref(slide);
  const copied = await copyTextToClipboard(url);
  if (copied) {
    showSnackbar({
      color: 'success',
      message: `Link direto copiado: ${String(slide.order).padStart(2, '0')} · ${slide.shortLabel}`,
    });
  } else {
    showSnackbar({ color: 'danger', message: 'Não foi possível copiar o link automaticamente.' });
  }
}

function onPopState(): void {
  const resolved = resolveRouteFromUrl(edition.value.slides, window.location.search, window.location.hash);
  activeView.value = resolved.view;
  activeSlideId.value = resolved.slideId;
  artFormat.value = resolved.format;
  updateDocumentTitle();
}

watch(
  () => [activeSlide.value.slug, edition.value.meta.year],
  () => syncBrowserUrl('replace'),
);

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
  syncBrowserUrl('replace');
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('popstate', onPopState);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('popstate', onPopState);
});
</script>
