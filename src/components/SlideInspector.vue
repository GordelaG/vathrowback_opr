<template>
  <FluxPane>
    <FluxPaneHeader
      icon="sliders"
      :title="`Arte #${String(slide.order).padStart(2, '0')} — ${slide.shortLabel}`"
      subtitle="Edição em tempo real com renderização tipográfica exata"
    >
      <template #after>
        <FluxBadge
          :color="slide.status === 'pending' ? 'warning' : slide.isEdited ? 'info' : 'success'"
          :label="slide.status === 'pending' ? 'Pendente' : slide.isEdited ? 'Editado' : 'Dados do PDF'"
          colored
          size="small"
        />
      </template>
    </FluxPaneHeader>

    <FluxPaneBody>
      <div class="form-stack">
        <div v-if="slide.sources.length" class="card-source-list"><strong>Origem dos dados</strong><p v-for="source in uniqueSources" :key="source.fileName + source.page">{{ source.fileName }} · página {{ source.page }}</p><small v-if="slide.isEdited">O texto foi ajustado após a importação.</small></div>
        <div v-if="slide.status === 'pending'" class="manual-review-box"><p>{{ slide.missingData.join(' ') }}</p><button class="text-button" :disabled="!canMarkReady" @click="markReady">Conferi o conteúdo: liberar exportação</button></div>
        <div class="form-grid-2">
          <FluxFormField label="Cabeçalho">
            <FluxFormInput
              :model-value="slide.header"
              placeholder="Retrospectiva 2026"
              @update:model-value="(v) => patch({ header: String(v ?? '') })"
            />
          </FluxFormField>

          <FluxFormField label="Ícone lateral">
            <FluxFormSelect
              :model-value="slide.icon"
              :options="iconOptions"
              @update:model-value="(v) => patch({ icon: (v as SlideIconType) || 'plane-plus' })"
            />
          </FluxFormField>
        </div>

        <FluxFormField label="Destaque principal (amarelo #FEDF00)">
          <FluxFormInput
            :model-value="slide.hero"
            placeholder="SBGR, TOP 23, 129.544..."
            @update:model-value="(v) => patch({ hero: String(v ?? '') })"
          />
        </FluxFormField>

        <FluxFormField label="Subtítulo (use Enter para quebrar linha)">
          <FluxFormTextArea
            :model-value="slide.subtitle"
            :rows="2"
            placeholder="é o aeroporto mais movimentado."
            @update:model-value="(v) => patch({ subtitle: String(v ?? '') })"
          />
        </FluxFormField>

        <FluxFormField
          label="Texto descritivo"
          hint="Use {{cyan:...}}, {{yellow:...}}, {{red:...}} ou **negrito** para destaques inline."
        >
          <FluxFormTextArea
            :model-value="slide.body"
            :rows="4"
            @update:model-value="(v) => patch({ body: String(v ?? '') })"
          />
          <div class="token-toolbar">
            <button type="button" class="token-btn is-cyan" @click="appendToken('{{cyan:123}}')">+ Ciano</button>
            <button type="button" class="token-btn is-yellow" @click="appendToken('{{yellow:10,00%}}')">+ Amarelo</button>
            <button type="button" class="token-btn is-red" @click="appendToken('{{red:2,50%}}')">+ Vermelho</button>
            <button type="button" class="token-btn" @click="appendToken('**negrito**')">+ Negrito</button>
          </div>
        </FluxFormField>

        <FluxFormField label="Rodapé da fonte / período">
          <FluxFormInput
            :model-value="slide.footnote"
            @update:model-value="(v) => patch({ footnote: String(v ?? '') })"
          />
        </FluxFormField>

        <!-- Slide 1: Airport Bars Editor -->
        <template v-if="slide.layout === 'airport-bars'">
          <FluxDivider>Ranking das 13 Barras (Aeroportos)</FluxDivider>
          <div class="bars-editor-list">
            <div
              v-for="(bar, idx) in slide.airportBars ?? []"
              :key="idx"
              class="bar-row-editor"
            >
              <input
                class="mini-input"
                :value="bar.icao"
                placeholder="ICAO"
                maxlength="4"
                @input="(e) => updateAirportBar(idx, { icao: (e.target as HTMLInputElement).value.toUpperCase() })"
              />
              <input
                class="mini-input"
                type="number"
                :value="bar.movements"
                placeholder="Movimentos"
                @input="(e) => updateAirportBar(idx, { movements: Number((e.target as HTMLInputElement).value || 0) })"
              />
              <input
                class="mini-input"
                type="number"
                step="0.01"
                :value="bar.pctChange"
                placeholder="%"
                @input="(e) => updateAirportBar(idx, { pctChange: (e.target as HTMLInputElement).value === '' ? undefined : Number((e.target as HTMLInputElement).value) })"
              />
              <FluxSecondaryButton
                icon-leading="trash"
                size="small"
                @click="removeAirportBar(idx)"
              />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="(slide.airportBars?.length ?? 0) < 13"
            icon-leading="plus"
            label="Adicionar aeroporto"
            size="small"
            @click="addAirportBar"
          />
        </template>

        <!-- Slide 9: Aircraft Bars + Diagonal Photo Editor -->
        <template v-if="slide.layout === 'aircraft-bars-photo'">
          <FluxDivider>Foto Diagonal do Pátio (Slide 9)</FluxDivider>
          <div class="photo-preview-box">
            <img :src="assetUrl(slide.photoUrl || 'assets/default-airport-apron.jpg')" alt="Foto pátio" />
          </div>
          <FluxDropZone
            accept="image/*"
            aria-label="Enviar foto do aeroporto"
            @select="handlePhotoDrop"
          >
            <template #default="{ showPicker }">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; padding: 4px 0;">
                <span style="font-size: 12px; color: var(--app-text-muted);">
                  Arraste uma foto real do aeroporto ou clique para trocar
                </span>
                <div style="display: flex; gap: 6px;">
                  <FluxSecondaryButton
                    icon-leading="upload"
                    label="Trocar foto"
                    size="small"
                    @click="showPicker"
                  />
                  <FluxSecondaryButton
                    v-if="slide.photoUrl && slide.photoUrl !== '/assets/default-airport-apron.jpg'"
                    icon-leading="rotate-left"
                    size="small"
                    @click="patch({ photoUrl: '/assets/default-airport-apron.jpg' })"
                  />
                </div>
              </div>
            </template>
          </FluxDropZone>

          <FluxDivider>Top 13 Aeronaves (Barras)</FluxDivider>
          <div class="bars-editor-list">
            <div
              v-for="(bar, idx) in slide.aircraftBars ?? []"
              :key="idx"
              class="bar-row-editor is-aircraft"
            >
              <input
                class="mini-input"
                :value="bar.icao"
                placeholder="B738"
                maxlength="5"
                @input="(e) => updateAircraftBar(idx, { icao: (e.target as HTMLInputElement).value.toUpperCase() })"
              />
              <input
                class="mini-input"
                type="number"
                :value="bar.movements"
                placeholder="Movimentos"
                @input="(e) => updateAircraftBar(idx, { movements: Number((e.target as HTMLInputElement).value || 0) })"
              />
              <FluxSecondaryButton
                icon-leading="trash"
                size="small"
                @click="removeAircraftBar(idx)"
              />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="(slide.aircraftBars?.length ?? 0) < 13"
            icon-leading="plus"
            label="Adicionar modelo"
            size="small"
            @click="addAircraftBar"
          />
        </template>
      </div>
    </FluxPaneBody>

    <FluxPaneFooter>
      <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 8px;">
        <FluxSecondaryButton
          icon-leading="rotate-left"
          label="Aplicar rodapé em todas"
          size="small"
          @click="$emit('apply-footnote-all', slide.footnote)"
        />
        <FluxPrimaryButton
          icon-leading="download"
          label="Baixar PNG"
          size="small"
          :disabled="slide.status !== 'ready'"
          @click="$emit('download-slide', slide)"
        />
      </div>
    </FluxPaneFooter>
  </FluxPane>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import {
  FluxBadge,
  FluxDivider,
  FluxDropZone,
  FluxFormField,
  FluxFormInput,
  FluxFormSelect,
  FluxFormTextArea,
  FluxPane,
  FluxPaneBody,
  FluxPaneFooter,
  FluxPaneHeader,
  FluxPrimaryButton,
  FluxSecondaryButton,
} from '@flux-ui/components';
import type { AirportBarItem, AircraftBarItem, SlideIconType, StorySlide } from '@shared/types';
import { assetUrl } from '@/lib/assets';

const props = defineProps<{
  slide: StorySlide;
}>();

const uniqueSources = computed(() => props.slide.sources.filter((s,i,all) => all.findIndex(x => x.fileName===s.fileName&&x.page===s.page)===i));
const canMarkReady = computed(() => !!props.slide.hero.trim() && props.slide.hero !== '—' && !!props.slide.subtitle.trim() && !!props.slide.body.trim() && !props.slide.missingData.includes(props.slide.body));
function markReady(): void { if (canMarkReady.value) patch({ status:'ready',dataSource:'manual',missingData:[] }); }

const emit = defineEmits<{
  update: [slide: StorySlide];
  'download-slide': [slide: StorySlide];
  'apply-footnote-all': [footnote: string];
}>();

const iconOptions = [
  { label: 'Avião (+ amarelo)', value: 'plane-plus', icon: 'plane' as const },
  { label: 'Avião (- vermelho)', value: 'plane-minus', icon: 'plane' as const },
  { label: 'Headset ATC (+ amarelo)', value: 'headset-plus', icon: 'headset' as const },
  { label: 'Headset ATC (- vermelho)', value: 'headset-minus', icon: 'headset' as const },
];

function patch(partial: Partial<StorySlide>): void {
  emit('update', {
    ...props.slide,
    ...partial,
    isEdited: true,
    dataSource: 'manual',
  });
}

function appendToken(token: string): void {
  const sep = props.slide.body.endsWith(' ') || !props.slide.body ? '' : ' ';
  patch({ body: `${props.slide.body}${sep}${token}` });
}

function updateAirportBar(idx: number, partial: Partial<AirportBarItem>): void {
  const list = [...(props.slide.airportBars ?? [])];
  list[idx] = { ...list[idx], ...partial };
  patch({ airportBars: list });
}

function removeAirportBar(idx: number): void {
  const list = [...(props.slide.airportBars ?? [])];
  list.splice(idx, 1);
  patch({ airportBars: list });
}

function addAirportBar(): void {
  const list = [...(props.slide.airportBars ?? []), { icao: 'SBXX', movements: 1000, pctChange: 10 }];
  patch({ airportBars: list });
}

function updateAircraftBar(idx: number, partial: Partial<AircraftBarItem>): void {
  const list = [...(props.slide.aircraftBars ?? [])];
  list[idx] = { ...list[idx], ...partial };
  patch({ aircraftBars: list });
}

function removeAircraftBar(idx: number): void {
  const list = [...(props.slide.aircraftBars ?? [])];
  list.splice(idx, 1);
  patch({ aircraftBars: list });
}

function addAircraftBar(): void {
  const list = [...(props.slide.aircraftBars ?? []), { icao: 'E195', movements: 300 }];
  patch({ aircraftBars: list });
}

function handlePhotoDrop(file: File): void {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      patch({ photoUrl: reader.result });
    }
  };
  reader.readAsDataURL(file);
}
</script>
