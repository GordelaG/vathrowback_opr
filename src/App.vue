<template>
  <FluxRoot>
    <div class="studio-shell">
      <header class="site-header">
        <div class="header-accent-line" aria-hidden="true" />
        <div class="nav-row">
          <div class="brand-group">
            <img class="brand-logo" :src="assetUrl(isDark ? 'assets/vatbrz-logo-yellow.svg' : 'assets/vatbrz-logo-blue.svg')" alt="VATBRZ" />
            <span class="dept-pill"><span class="dept-dot" aria-hidden="true" />Operações</span>
          </div>
          <nav class="desktop-nav" aria-label="Navegação do estúdio">
            <button class="nav-tab" :class="{ 'is-active': activeView === 'import' }" @click="activeView = 'import'"><FluxIcon name="upload" :size="14" /><span>Importar PDFs</span></button>
            <button class="nav-tab" :class="{ 'is-active': activeView === 'studio' }" @click="activeView = 'studio'"><FluxIcon name="wand-magic-sparkles" :size="14" /><span>Estúdio ({{ state.slides.length }})</span></button>
            <button class="nav-tab" :class="{ 'is-active': activeView === 'gallery' }" @click="activeView = 'gallery'"><FluxIcon name="grip" :size="14" /><span>Galeria</span></button>
          </nav>
          <div class="nav-actions">
            <FluxSecondaryButton icon-leading="floppy-disk" :label="dirty ? 'Salvar alterações' : 'Salvar'" size="small" @click="saveEdition" />
            <button class="vat-primary-pill" :disabled="exportingZip || !readySlides.length" @click="exportAllZip"><FluxIcon name="file-zipper" :size="14" /><span>{{ exportingZip ? 'Gerando ZIP…' : `ZIP (${readySlides.length})` }}</span></button>
            <FluxSecondaryButton :icon-leading="isDark ? 'sun' : 'moon'" :aria-label="isDark ? 'Ativar tema claro' : 'Ativar tema escuro'" size="small" @click="toggleTheme" />
          </div>
        </div>
      </header>
      <div class="context-strip">
        <span class="eyebrow"><span>Retrospectiva {{ state.config.year }}</span><span>·</span><span>Instagram & Discord</span></span>
        <div class="context-meta"><span class="mono">{{ periodLabel }}</span><FluxBadge :color="readySlides.length ? 'success' : 'info'" :label="`${readySlides.length}/${state.slides.length} cards prontos`" colored size="small" /><span v-if="dirty" class="unsaved-label">Alterações não salvas</span></div>
      </div>

      <PdfImportView v-show="activeView === 'import'" :current-state="state" @apply="applyImportedState" @busy="importing = $event" />

      <main v-if="activeView === 'studio'" class="studio-workspace">
        <div class="slide-rail">
          <FluxPane>
            <FluxPaneHeader icon="layer-group" :title="`${state.slides.length} cards da retrospectiva`" subtitle="Use as setas para navegar" />
            <div class="slide-rail-list">
              <button v-for="slide in state.slides" :key="slide.id" class="slide-item" :class="{ 'is-active': slide.id === activeSlide.id }" @click="activeSlideId = slide.id">
                <span class="slide-index">{{ String(slide.order).padStart(2,'0') }}</span>
                <div class="slide-item-info"><span class="slide-item-title">{{ slide.shortLabel }}</span><span class="slide-item-hero">{{ slide.status === 'pending' ? 'Aguardando dados / revisão' : slide.hero }}</span></div>
                <span v-if="slide.status === 'pending'" class="pending-dot" title="Dados pendentes" /><span v-else-if="slide.isEdited" class="edited-dot" title="Editado manualmente" />
              </button>
            </div>
            <FluxPaneFooter><FluxSecondaryButton icon-leading="upload" label="Importar relatórios" size="small" @click="activeView = 'import'" /></FluxPaneFooter>
          </FluxPane>
        </div>
        <section class="stage-column">
          <div class="stage-toolbar">
            <div class="stage-navigation"><FluxSecondaryButton icon-leading="arrow-left" aria-label="Card anterior" size="small" :disabled="activeIndex <= 0" @click="goRelative(-1)" /><FluxBadge color="gray" :label="`Card ${activeIndex + 1}/${state.slides.length}`" size="small" /><FluxSecondaryButton icon-leading="arrow-right" aria-label="Próximo card" size="small" :disabled="activeIndex >= state.slides.length - 1" @click="goRelative(1)" /></div>
            <div class="format-switcher" role="group" aria-label="Formato da arte"><button class="format-choice" :class="{selected:artFormat==='instagram'}" @click="artFormat='instagram'">Instagram</button><button class="format-choice" :class="{selected:artFormat==='discord'}" @click="artFormat='discord'">Discord</button></div>
            <FluxSecondaryButton icon-leading="download" label="Baixar PNG" size="small" :disabled="activeSlide.status !== 'ready'" @click="downloadSingleSlide(activeSlide)" />
          </div>
          <FluxNotice v-if="activeSlide.status === 'pending'" color="warning" title="Este card precisa de dados" :message="activeSlide.missingData.join(' ')" is-fluid />
          <div v-if="artFormat === 'discord' && showDiscordMockup" class="discord-mockup-shell"><div class="discord-mockup-channel"># anuncios-vatbrz</div><div class="discord-mockup-msg"><div class="discord-mockup-avatar"><img :src="assetUrl('assets/vatbrz-logo-yellow.svg')" alt="" /></div><div class="discord-mockup-body"><div class="discord-mockup-author">VATSIM Brasil <span class="discord-mockup-badge">OFICIAL</span></div><div class="discord-mockup-text">{{ activeSlide.header }}</div><div class="discord-mockup-embed"><StoryCanvas :slide="activeSlide" format="discord" /></div></div></div></div>
          <div v-else class="stage-canvas-frame" :class="{ 'is-discord': artFormat === 'discord' }"><StoryCanvas :slide="activeSlide" :format="artFormat" :show-safe-zones="artFormat === 'instagram' && showSafeZones" :show-sticker-preview="artFormat === 'instagram' && showStickerPreview" /></div>
          <div v-if="artFormat === 'instagram'" class="stage-controls-row"><label class="toggle-chip"><FluxToggle v-model="showSafeZones" /><span>Zona segura Stories</span></label><label class="toggle-chip"><FluxToggle v-model="showStickerPreview" /><span>Simular adesivo</span></label></div>
          <div v-else class="stage-controls-row"><label class="toggle-chip"><FluxToggle v-model="showDiscordMockup" /><span>Simular post no Discord</span></label></div>
        </section>
        <aside class="inspector-column"><SlideInspector :slide="activeSlide" @update="updateSlide" @download-slide="downloadSingleSlide" @apply-footnote-all="applyFootnoteToAll" /></aside>
      </main>
      <GalleryView v-else-if="activeView === 'gallery'" :slides="state.slides" :year="state.config.year" :format="artFormat" :exporting-zip="exportingZip" :show-sticker-preview="showStickerPreview" @update:format="artFormat = $event" @select-slide="openSlide" @download-slide="downloadSingleSlide" @export-zip="exportAllZip" />
      <footer class="site-footer"><div class="footer-inner"><div class="footer-brand-mark"><span>© {{ new Date().getFullYear() }} VATBRZ · Operações · Dados dos relatórios importados</span></div><div class="footer-links"><a href="https://vatsim.com.br" target="_blank" rel="noopener noreferrer">Portal VATBRZ</a></div></div></footer>
    </div>
  </FluxRoot>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import JSZip from 'jszip';
import { FluxBadge, FluxIcon, FluxNotice, FluxPane, FluxPaneFooter, FluxPaneHeader, FluxRoot, FluxSecondaryButton, FluxToggle, showSnackbar } from '@flux-ui/components';
import type { ArtFormat, RetrospectivaState, StorySlide } from '@shared/types';
import { displayDate } from '@shared/format';
import { createEmptyState } from '@/lib/reportSlides';
import { loadEdition, saveEditionLocally } from '@/lib/editionStorage';
import { assetUrl } from '@/lib/assets';
import { preloadStoryAssets, renderSlideToBlob, slideFilename } from '@/lib/storyRenderer';
import StoryCanvas from '@/components/StoryCanvas.vue';
import SlideInspector from '@/components/SlideInspector.vue';
import GalleryView from '@/components/GalleryView.vue';
import PdfImportView from '@/components/PdfImportView.vue';

const params = new URLSearchParams(location.search);
const initialView = params.get('view');
const activeView = ref<'import'|'studio'|'gallery'>(initialView === 'studio' || initialView === 'gallery' ? initialView : 'import');
const state = ref<RetrospectivaState>(createEmptyState());
const activeSlideId = ref(params.get('slide') ?? state.value.slides[0].id);
const artFormat = ref<ArtFormat>(params.get('format') === 'discord' ? 'discord' : 'instagram');
const showSafeZones = ref(false), showStickerPreview = ref(false), showDiscordMockup = ref(false);
const exportingZip = ref(false), dirty = ref(false), importing = ref(false);
const isDark = ref(true);
try { isDark.value = (params.get('theme') ?? localStorage.getItem('vatbrz_theme')) !== 'light'; } catch { /* default theme */ }
function applyTheme() { document.documentElement.setAttribute('data-theme',isDark.value?'dark':'light'); document.documentElement.toggleAttribute('dark',isDark.value); }
function toggleTheme() { isDark.value=!isDark.value; applyTheme(); try { localStorage.setItem('vatbrz_theme',isDark.value?'dark':'light'); } catch { /* theme is optional */ } }
applyTheme();
const readySlides = computed(()=>state.value.slides.filter(s=>s.status==='ready'));
const activeIndex = computed(()=>Math.max(0,state.value.slides.findIndex(s=>s.id===activeSlideId.value)));
const activeSlide = computed(()=>state.value.slides[activeIndex.value]);
const periodLabel = computed(()=>state.value.config.startDate ? `${displayDate(state.value.config.startDate)} a ${displayDate(state.value.config.endDate)}` : 'Importe os PDFs para começar');
function goRelative(delta:number) { const next=state.value.slides[activeIndex.value+delta]; if(next) activeSlideId.value=next.id; }
function openSlide(id:string) { activeSlideId.value=id;activeView.value='studio'; }
function updateSlide(slide:StorySlide) { state.value.slides=state.value.slides.map(s=>s.id===slide.id?slide:s);dirty.value=true; }
function applyFootnoteToAll(footnote:string) { state.value.slides=state.value.slides.map(s=>({...s,footnote,isEdited:true}));dirty.value=true;showSnackbar({color:'success',message:'Rodapé aplicado a todos os cards.'}); }
function download(blob:Blob,name:string) { const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000); }
async function downloadSingleSlide(slide:StorySlide) {
  if(slide.status!=='ready') return;
  try { download(await renderSlideToBlob(slide,{format:artFormat.value}),slideFilename(slide,state.value.config.year,artFormat.value)); }
  catch(err) { showSnackbar({color:'danger',message:`Falha ao exportar: ${String(err)}`}); }
}
async function exportAllZip() {
  if(!readySlides.value.length || exportingZip.value) return;
  exportingZip.value=true;
  try {
    const zip=new JSZip();const fmt=artFormat.value;const year=state.value.config.year;
    const slides=structuredClone(readySlides.value.map(s=>JSON.parse(JSON.stringify(s))));
    for(const slide of slides) zip.file(slideFilename(slide,year,fmt),await renderSlideToBlob(slide,{format:fmt}));
    download(await zip.generateAsync({type:'blob'}),`vatbrz-retrospectiva-${year}-${fmt}-${slides.length}-cards.zip`);
    showSnackbar({color:'success',message:`${slides.length} cards prontos exportados. Cards pendentes ficam fora do ZIP.`});
  } catch(err) { showSnackbar({color:'danger',message:`Falha ao gerar ZIP: ${String(err)}`}); }
  finally { exportingZip.value=false; }
}
function saveEdition() { try {saveEditionLocally(state.value);dirty.value=false;showSnackbar({color:'success',message:'Edição salva neste navegador.'});} catch(err) {showSnackbar({color:'danger',message:String(err)});} }
function applyImportedState(imported:RetrospectivaState) {
  state.value=imported;activeSlideId.value=imported.slides[0].id;dirty.value=true;activeView.value='studio';
  void nextTick(() => window.scrollTo({ top: 0 }));
  try {saveEditionLocally(imported);dirty.value=false;showSnackbar({color:'success',message:`${readySlides.value.length} cards preenchidos. Edição salva no navegador.`});}
  catch(err) {showSnackbar({color:'warning',message:`Os cards foram aplicados, mas não salvos. ${String(err)}`});}
}
function onKeyDown(e:KeyboardEvent) { if(activeView.value!=='studio'||(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable=true]'))return;if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();goRelative(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1);} }
function beforeUnload(e:BeforeUnloadEvent){if(dirty.value||importing.value){e.preventDefault();e.returnValue='';}}
onMounted(()=>{window.addEventListener('keydown',onKeyDown);window.addEventListener('beforeunload',beforeUnload);try{const saved=loadEdition();if(saved){state.value=saved;if(!initialView)activeView.value='studio';}}catch(err){showSnackbar({color:'warning',message:`Não foi possível restaurar a edição. ${String(err)}`});}void preloadStoryAssets();});
onBeforeUnmount(()=>{window.removeEventListener('keydown',onKeyDown);window.removeEventListener('beforeunload',beforeUnload);});
</script>
