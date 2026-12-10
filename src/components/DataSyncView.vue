<template>
  <div class="page-container">
    <!-- GitHub Pages / Static Mode Banner + Snapshot JSON Exchange -->
    <FluxPane>
      <FluxPaneHeader
        icon="cloud-arrow-down"
        :title="runtimeMode === 'backend' ? 'Backend StatSim Conectado' : 'Modo Estático (GitHub Pages) — Portabilidade JSON & API Remota'"
        :subtitle="
          runtimeMode === 'backend'
            ? 'Sincronize os dados direto da API do StatSim e exporte o snapshot JSON para publicar no GitHub Pages.'
            : 'No GitHub Pages o navegador não consegue chamar api.statsim.net diretamente por CORS; importe um snapshot JSON gerado localmente ou conecte um backend.'
        "
      >
        <template #after>
          <FluxBadge
            :color="runtimeMode === 'backend' ? 'success' : 'info'"
            :label="runtimeMode === 'backend' ? 'API Online' : 'GitHub Pages'"
            colored
            size="small"
          />
        </template>
      </FluxPaneHeader>
      <FluxPaneBody>
        <div class="form-stack">
          <div style="display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: 260px;">
              <FluxFormField
                label="URL do Servidor API local ou remoto (opcional)"
                hint="Ex.: http://127.0.0.1:3470 ao rodar pnpm dev:server na sua máquina enquanto usa o GitHub Pages."
              >
                <FluxFormInput v-model="customApiBase" placeholder="Vazio = automático (/api)" />
              </FluxFormField>
            </div>
            <FluxSecondaryButton
              icon-leading="plug"
              label="Conectar / Redetectar API"
              :is-loading="checkingApi"
              size="small"
              @click="applyApiBase"
            />
            <FluxSecondaryButton
              icon-leading="download"
              label="Exportar JSON (retrospectiva.json)"
              size="small"
              @click="downloadStateJson"
            />
            <FluxPrimaryButton
              icon-leading="upload"
              label="Importar JSON"
              size="small"
              @click="jsonFileInput?.click()"
            />
            <input
              ref="jsonFileInput"
              type="file"
              accept="application/json,.json"
              style="display: none"
              @change="handleJsonImport"
            />
          </div>
        </div>
      </FluxPaneBody>
    </FluxPane>

    <!-- Top KPI Strip -->
    <div v-if="runtimeMode === 'backend'" class="kpi-strip">
      <div class="kpi-box">
        <span class="kpi-label">Voos BR em {{ config.year }}</span>
        <span class="kpi-value">{{ formatIntBR(coverage.current?.totalBrFlights ?? 0) }}</span>
        <span class="kpi-sub">
          {{ coverage.current?.flightsDone ?? 0 }} / {{ coverage.current?.totalDays ?? 0 }} dias sincronizados
        </span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">Sessões ATC BR em {{ config.year }}</span>
        <span class="kpi-value">{{ formatIntBR(coverage.current?.totalBrAtcSessions ?? 0) }}</span>
        <span class="kpi-sub">
          {{ coverage.current?.atcDone ?? 0 }} / {{ coverage.current?.totalDays ?? 0 }} dias sincronizados
        </span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">Voos BR em {{ config.previousYear }} (base YoY)</span>
        <span class="kpi-value">{{ formatIntBR(coverage.previous?.totalBrFlights ?? 0) }}</span>
        <span class="kpi-sub">
          {{ coverage.previous?.flightsDone ?? 0 }} / {{ coverage.previous?.totalDays ?? 0 }} dias sincronizados
        </span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">Sessões ATC BR em {{ config.previousYear }}</span>
        <span class="kpi-value">{{ formatIntBR(coverage.previous?.totalBrAtcSessions ?? 0) }}</span>
        <span class="kpi-sub">
          {{ coverage.previous?.atcDone ?? 0 }} / {{ coverage.previous?.totalDays ?? 0 }} dias sincronizados
        </span>
      </div>
    </div>

    <div class="sync-grid">
      <!-- Left Column: API Key, Period & Sync Launcher -->
      <div class="form-stack">
        <FluxPane v-if="runtimeMode === 'backend'">
          <FluxPaneHeader
            icon="key"
            title="Conexão com a API do StatSim"
            subtitle="Autenticação via X-API-Key (padrão vathrowback)"
          >
            <template #after>
              <FluxBadge
                :color="settings.hasApiKey ? 'success' : 'warning'"
                :label="settings.hasApiKey ? `Chave ativa (${settings.apiKeyPreview})` : 'Sem API Key'"
                colored
                size="small"
              />
            </template>
          </FluxPaneHeader>

          <FluxPaneBody>
            <div class="form-stack">
              <FluxFormField
                label="StatSim API Key (X-API-Key)"
                hint="Gere gratuitamente com seu login VATSIM em https://statsim.net/api-keys"
              >
                <FluxFormInput
                  v-model="apiKeyInput"
                  type="password"
                  icon-leading="key"
                  :placeholder="settings.hasApiKey ? 'Deixe vazio para manter a chave salva' : 'Cole sua X-API-Key do StatSim'"
                />
              </FluxFormField>

              <div style="display: grid; grid-template-columns: 1.8fr 1fr 1fr; gap: 10px;">
                <FluxFormField label="Base URL API">
                  <FluxFormInput v-model="apiUrlInput" placeholder="https://api.statsim.net/api" />
                </FluxFormField>

                <FluxFormField label="Janela /Flights (h)">
                  <FluxFormInput v-model="windowHoursInput" type="number" :min="1" :max="24" />
                </FluxFormField>

                <FluxFormField label="Workers paralelos">
                  <FluxFormInput v-model="concurrencyInput" type="number" :min="1" :max="8" />
                </FluxFormField>
              </div>

              <FluxNotice
                v-if="connectionTestResult"
                :color="connectionTestResult.ok ? 'success' : 'danger'"
                :title="connectionTestResult.ok ? 'Conexão StatSim OK' : 'Falha na autenticação'"
                :message="connectionTestResult.message"
                is-fluid
              />
            </div>
          </FluxPaneBody>

          <FluxPaneFooter>
            <div style="display: flex; gap: 8px; justify-content: space-between; width: 100%; flex-wrap: wrap;">
              <FluxSecondaryButton
                icon-leading="plug"
                label="Testar conexão"
                :is-loading="testingConnection"
                size="small"
                @click="runConnectionTest"
              />
              <FluxPrimaryButton
                icon-leading="floppy-disk"
                label="Salvar credenciais"
                :is-loading="savingSettings"
                size="small"
                @click="saveSettings"
              />
            </div>
          </FluxPaneFooter>
        </FluxPane>

        <FluxPane>
          <FluxPaneHeader
            icon="calendar"
            title="Período de Comparação & Parâmetros"
            subtitle="Define o recorte exato dos dados comparativos (ex.: 1º/1 a 8/12)"
          />

          <FluxPaneBody>
            <div class="form-stack">
              <div class="form-grid-2">
                <FluxFormField label="Ano da Retrospectiva">
                  <FluxFormInput
                    :model-value="String(localConfig.year)"
                    type="number"
                    :min="2020"
                    :max="2035"
                    @update:model-value="(v) => updateYear(Number(v || 2026))"
                  />
                </FluxFormField>
                <FluxFormField label="Ano Comparativo (Anterior)">
                  <FluxFormInput
                    :model-value="String(localConfig.previousYear)"
                    type="number"
                    :min="2019"
                    :max="2034"
                    @update:model-value="(v) => (localConfig.previousYear = Number(v || localConfig.year - 1))"
                  />
                </FluxFormField>
              </div>

              <div class="form-grid-4">
                <FluxFormField label="Dia início">
                  <FluxFormInput
                    :model-value="String(localConfig.startDay)"
                    type="number"
                    :min="1"
                    :max="31"
                    @update:model-value="(v) => (localConfig.startDay = Number(v || 1))"
                  />
                </FluxFormField>
                <FluxFormField label="Mês início">
                  <FluxFormInput
                    :model-value="String(localConfig.startMonth)"
                    type="number"
                    :min="1"
                    :max="12"
                    @update:model-value="(v) => (localConfig.startMonth = Number(v || 1))"
                  />
                </FluxFormField>
                <FluxFormField label="Dia fim">
                  <FluxFormInput
                    :model-value="String(localConfig.endDay)"
                    type="number"
                    :min="1"
                    :max="31"
                    @update:model-value="(v) => (localConfig.endDay = Number(v || 8))"
                  />
                </FluxFormField>
                <FluxFormField label="Mês fim">
                  <FluxFormInput
                    :model-value="String(localConfig.endMonth)"
                    type="number"
                    :min="1"
                    :max="12"
                    @update:model-value="(v) => (localConfig.endMonth = Number(v || 12))"
                  />
                </FluxFormField>
              </div>

              <div v-if="runtimeMode === 'backend'" class="form-grid-2">
                <FluxFormField
                  label="Mín. movimentos ano anterior (Slide 5)"
                  hint="Evita distorção % em aeródromos com 1–5 voos"
                >
                  <FluxFormInput
                    :model-value="String(localConfig.minPrevAirportMovements)"
                    type="number"
                    :min="1"
                    @update:model-value="(v) => (localConfig.minPrevAirportMovements = Number(v || 100))"
                  />
                </FluxFormField>
                <FluxFormField
                  label="Mín. horas TWR ano anterior (Slide 15)"
                  hint="Base mínima em horas no Sudeste (padrão 1h)"
                >
                  <FluxFormInput
                    :model-value="String(localConfig.minPrevTowerHours)"
                    type="number"
                    :min="0.1"
                    :step="0.5"
                    @update:model-value="(v) => (localConfig.minPrevTowerHours = Number(v || 1))"
                  />
                </FluxFormField>
              </div>

              <div v-if="runtimeMode === 'backend'" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 4px; flex-wrap: wrap;">
                <label class="toggle-chip">
                  <FluxToggle v-model="forceRedownload" />
                  <span>Forçar re-download de dias já concluídos</span>
                </label>

                <FluxSecondaryButton
                  icon-leading="database"
                  label="Importar OurAirports BR"
                  :is-loading="importingAirports"
                  size="small"
                  @click="runImportAirports"
                />
              </div>
            </div>
          </FluxPaneBody>

          <FluxPaneFooter>
            <div style="display: flex; gap: 8px; flex-wrap: wrap; width: 100%; justify-content: space-between;">
              <div v-if="runtimeMode === 'backend'" style="display: flex; gap: 8px; flex-wrap: wrap;">
                <FluxPrimaryButton
                  v-if="!syncStatus.running"
                  icon-leading="cloud-arrow-down"
                  label="Sincronizar Voos + ATC"
                  size="small"
                  @click="launchSync('both')"
                />
                <FluxSecondaryButton
                  v-if="!syncStatus.running"
                  icon-leading="headset"
                  label="Só ATC"
                  size="small"
                  @click="launchSync('atc')"
                />
                <FluxSecondaryButton
                  v-if="!syncStatus.running"
                  icon-leading="plane"
                  label="Só Voos"
                  size="small"
                  @click="launchSync('flights')"
                />
                <FluxDestructiveButton
                  v-else
                  icon-leading="stop"
                  label="Interromper Sync"
                  size="small"
                  @click="cancelSync"
                />
              </div>

              <FluxSecondaryButton
                icon-leading="wand-magic-sparkles"
                :label="runtimeMode === 'backend' ? 'Recalcular 15 Artes' : 'Aplicar Ano & Eventos nas Artes'"
                :is-loading="recalculating"
                size="small"
                @click="triggerRecalculate"
              />
            </div>
          </FluxPaneFooter>
        </FluxPane>

        <!-- Events Manager (Slides 11 & 14) -->
        <FluxPane>
          <FluxPaneHeader
            icon="tower-broadcast"
            title="Eventos VATBRZ (Slides 11 e 14)"
            subtitle="Configure os totais oficiais de eventos ou cadastre a lista para cálculo automático"
          />
          <FluxPaneBody>
            <div class="form-stack">
              <div v-if="runtimeMode === 'backend'" style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
                <label class="toggle-chip">
                  <FluxToggle v-model="localEvents.useManualTotals" />
                  <span>Usar totais diretos de eventos</span>
                </label>

                <FluxSecondaryButton
                  icon-leading="rotate"
                  label="Puxar eventos BRZ (my.vatsim.net)"
                  :is-loading="syncingVatsimEvents"
                  size="small"
                  @click="syncVatsimEvents"
                />
              </div>

              <template v-if="localEvents.useManualTotals || runtimeMode === 'static'">
                <div class="form-grid-2">
                  <FluxFormField :label="`Qtd. Eventos (${localConfig.year})`">
                    <FluxFormInput
                      :model-value="String(localEvents.currentEventsCount)"
                      type="number"
                      :min="0"
                      @update:model-value="(v) => (localEvents.currentEventsCount = Number(v || 0))"
                    />
                  </FluxFormField>
                  <FluxFormField :label="`Movimentos em Eventos (${localConfig.year})`">
                    <FluxFormInput
                      :model-value="String(localEvents.currentEventMovements)"
                      type="number"
                      :min="0"
                      @update:model-value="(v) => (localEvents.currentEventMovements = Number(v || 0))"
                    />
                  </FluxFormField>
                  <FluxFormField :label="`Qtd. Eventos (${localConfig.previousYear})`">
                    <FluxFormInput
                      :model-value="String(localEvents.previousEventsCount)"
                      type="number"
                      :min="0"
                      @update:model-value="(v) => (localEvents.previousEventsCount = Number(v || 0))"
                    />
                  </FluxFormField>
                  <FluxFormField :label="`Movimentos em Eventos (${localConfig.previousYear})`">
                    <FluxFormInput
                      :model-value="String(localEvents.previousEventMovements)"
                      type="number"
                      :min="0"
                      @update:model-value="(v) => (localEvents.previousEventMovements = Number(v || 0))"
                    />
                  </FluxFormField>
                </div>
              </template>

              <template v-else>
                <div class="form-grid-2">
                  <FluxFormField label="Nome do evento">
                    <FluxFormInput v-model="newEvent.name" placeholder="Real Ops Guarulhos 2026" />
                  </FluxFormField>
                  <FluxFormField label="Aeroportos (vírgula)">
                    <FluxFormInput v-model="newEventAirports" placeholder="SBGR, SBSP" />
                  </FluxFormField>
                  <FluxFormField label="Início (UTC ISO)">
                    <FluxFormInput v-model="newEvent.startTime" placeholder="2026-07-18T14:00:00Z" />
                  </FluxFormField>
                  <FluxFormField label="Fim (UTC ISO)">
                    <FluxFormInput v-model="newEvent.endTime" placeholder="2026-07-18T22:00:00Z" />
                  </FluxFormField>
                </div>
                <FluxSecondaryButton
                  icon-leading="plus"
                  label="Adicionar evento na base"
                  size="small"
                  @click="addSingleEvent"
                />

                <div v-if="divisionEvents.length > 0" class="events-list">
                  <div v-for="ev in divisionEvents" :key="ev.id" class="event-row">
                    <div>
                      <strong>{{ ev.name }}</strong>
                      <div style="font-size: 11px; color: var(--muted);">
                        {{ ev.startTime.slice(0, 16) }} • {{ ev.airports.join(', ') || 'Sem ICAO' }} •
                        <span style="color: var(--vat-yellow); font-weight: 700;">
                          {{ ev.computedMovements ?? 0 }} mov.
                        </span>
                      </div>
                    </div>
                    <FluxSecondaryButton
                      icon-leading="trash"
                      size="small"
                      @click="ev.id && removeEvent(ev.id)"
                    />
                  </div>
                </div>
                <FluxNotice
                  v-else
                  color="info"
                  title="Sem eventos individuais cadastrados"
                  message="Cadastre eventos acima, sincronize do my.vatsim.net ou ative 'Usar totais diretos de eventos'."
                  is-fluid
                />
              </template>
            </div>
          </FluxPaneBody>
        </FluxPane>
      </div>

      <!-- Right Column: Live Progress & Day-by-Day Coverage Heatmaps (or GitHub Pages Guide) -->
      <div class="form-stack">
        <template v-if="runtimeMode === 'backend'">
          <FluxPane>
            <FluxPaneHeader
              icon="chart-bar"
              title="Progresso da Sincronização em Tempo Real"
              :subtitle="syncStatus.running ? `Baixando ${syncStatus.currentDate ?? '...'}` : 'Pronto para sincronizar via api.statsim.net'"
            >
              <template #after>
                <FluxBadge
                  :color="syncStatus.running ? 'info' : syncStatus.failedDays > 0 ? 'warning' : 'success'"
                  :label="syncStatus.running ? 'Executando' : 'Ocioso'"
                  :is-loading="syncStatus.running"
                  colored
                  size="small"
                />
              </template>
            </FluxPaneHeader>

            <FluxPaneBody>
              <div class="form-stack">
                <FluxProgressBar
                  :value="syncStatus.completedDays"
                  :max="Math.max(1, syncStatus.totalDays)"
                  :color="syncStatus.failedDays > 0 ? 'warning' : 'primary'"
                  :status="
                    syncStatus.totalDays > 0
                      ? `${syncStatus.completedDays} / ${syncStatus.totalDays} tarefas concluídas • ${formatIntBR(syncStatus.flightsDownloaded)} voos BR • ${formatIntBR(syncStatus.atcSessionsDownloaded)} ATC BR`
                      : 'Nenhuma tarefa executada nesta sessão'
                  "
                />

                <FluxNotice
                  v-if="syncStatus.lastError"
                  color="danger"
                  title="Último erro reportado"
                  :message="syncStatus.lastError"
                  is-fluid
                />

                <div v-if="syncStatus.logs.length > 0" class="sync-log-box">
                  <div
                    v-for="(entry, i) in syncStatus.logs"
                    :key="i"
                    :class="`log-${entry.level}`"
                  >
                    [{{ entry.at.slice(11, 19) }}] {{ entry.message }}
                  </div>
                </div>
              </div>
            </FluxPaneBody>
          </FluxPane>

          <FluxPane>
            <FluxPaneHeader
              icon="database"
              title="Cobertura Diária Local (SQLite)"
              subtitle="Cada quadrado representa 1 dia UTC — Verde: concluído • Amarelo: parcial • Vermelho: falha • Cinza: pendente"
            >
              <template #after>
                <FluxSecondaryButton
                  icon-leading="rotate"
                  label="Atualizar"
                  size="small"
                  @click="refreshCoverage"
                />
              </template>
            </FluxPaneHeader>

            <FluxPaneBody>
              <div class="form-stack">
                <div v-for="bucket in coverageBuckets" :key="bucket.label">
                  <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px;">
                    <strong style="font-size: 13px;">{{ bucket.label }}</strong>
                    <span class="mono" style="font-size: 11.5px; color: var(--muted);">
                      Voos: {{ bucket.data?.flightsDone ?? 0 }}/{{ bucket.data?.totalDays ?? 0 }} •
                      ATC: {{ bucket.data?.atcDone ?? 0 }}/{{ bucket.data?.totalDays ?? 0 }}
                    </span>
                  </div>

                  <div style="font-size: 11px; color: var(--muted); margin-top: 6px;">Voos Brasileiros</div>
                  <div class="coverage-heatmap">
                    <span
                      v-for="d in bucket.data?.days ?? []"
                      :key="`f-${d.date}`"
                      class="cov-cell"
                      :class="`is-${d.flightsStatus}`"
                      :title="`${d.date} (Voos): ${d.flightsStatus} (${d.flightsCount} voos BR)`"
                    />
                  </div>

                  <div style="font-size: 11px; color: var(--muted); margin-top: 8px;">Sessões ATC Brasileiras</div>
                  <div class="coverage-heatmap">
                    <span
                      v-for="d in bucket.data?.days ?? []"
                      :key="`a-${d.date}`"
                      class="cov-cell"
                      :class="`is-${d.atcStatus}`"
                      :title="`${d.date} (ATC): ${d.atcStatus} (${d.atcCount} sessões BR)`"
                    />
                  </div>
                </div>
              </div>
            </FluxPaneBody>
          </FluxPane>
        </template>

        <FluxPane v-else>
          <FluxPaneHeader
            icon="circle-info"
            title="Como atualizar com dados do StatSim no GitHub Pages"
            subtitle="Fluxo recomendado para a equipe de Operações da VATBRZ"
          />
          <FluxPaneBody>
            <div class="form-stack" style="font-size: 13.5px; line-height: 1.65; color: var(--muted);">
              <p style="margin: 0;">
                <strong style="color: var(--foreground);">1. Sincronização local (StatSim → SQLite):</strong>
                rode <code class="mono">pnpm dev</code> no computador, configure sua <code class="mono">X-API-Key</code> do StatSim, baixe os dias do período e clique em <strong>Recalcular 15 Artes</strong>.
              </p>
              <p style="margin: 0;">
                <strong style="color: var(--foreground);">2. Publicar os dados no GitHub Pages:</strong>
                clique em <strong>Exportar JSON</strong> (ou rode <code class="mono">pnpm export:pages-data</code>) para gravar em <code class="mono">public/data/retrospectiva.json</code> e envie o commit para o GitHub — o workflow publica automaticamente!
              </p>
              <p style="margin: 0;">
                <strong style="color: var(--foreground);">3. Edição colaborativa direto no navegador:</strong>
                qualquer membro da equipe pode abrir o GitHub Pages, importar o JSON, ajustar textos/fotos no Estúdio e baixar as 15 artes em <strong>Instagram (1080×1920)</strong> ou <strong>Discord (1920×1080)</strong>.
              </p>
            </div>
          </FluxPaneBody>
        </FluxPane>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import {
  FluxBadge,
  FluxDestructiveButton,
  FluxFormField,
  FluxFormInput,
  FluxNotice,
  FluxPane,
  FluxPaneBody,
  FluxPaneFooter,
  FluxPaneHeader,
  FluxPrimaryButton,
  FluxProgressBar,
  FluxSecondaryButton,
  FluxToggle,
  showSnackbar,
} from '@flux-ui/components';
import type {
  AppSettings,
  CoverageSummary,
  DivisionEvent,
  EventSummaryManual,
  PeriodConfig,
  RetrospectivaState,
  SyncStatus,
} from '@shared/types';
import { formatIntBR } from '@shared/format';
import { api, type RuntimeMode } from '@/lib/api';

const props = defineProps<{
  config: PeriodConfig;
  eventsSummary: EventSummaryManual;
  recalculating: boolean;
  runtimeMode: RuntimeMode;
  currentState: RetrospectivaState;
}>();

const emit = defineEmits<{
  recalculate: [config: PeriodConfig, eventsSummary: EventSummaryManual];
  'import-state': [state: RetrospectivaState];
  'mode-changed': [mode: RuntimeMode];
}>();

const localConfig = reactive<PeriodConfig>({ ...props.config });
const localEvents = reactive<EventSummaryManual>({ ...props.eventsSummary });

watch(
  () => props.config,
  (v) => Object.assign(localConfig, v),
  { deep: true },
);
watch(
  () => props.eventsSummary,
  (v) => Object.assign(localEvents, v),
  { deep: true },
);

const customApiBase = ref(api.getApiBase());
const checkingApi = ref(false);
const jsonFileInput = ref<HTMLInputElement | null>(null);

const settings = ref<AppSettings>({
  hasApiKey: false,
  apiKeyPreview: '',
  apiUrl: 'https://api.statsim.net/api',
  flightWindowHours: 6,
  concurrency: 3,
});

const apiKeyInput = ref('');
const apiUrlInput = ref('https://api.statsim.net/api');
const windowHoursInput = ref('6');
const concurrencyInput = ref('3');
const savingSettings = ref(false);
const testingConnection = ref(false);
const importingAirports = ref(false);
const syncingVatsimEvents = ref(false);
const forceRedownload = ref(false);
const connectionTestResult = ref<{ ok: boolean; message: string } | null>(null);

const syncStatus = ref<SyncStatus>({
  running: false,
  kind: null,
  totalDays: 0,
  completedDays: 0,
  failedDays: 0,
  currentDate: null,
  flightsDownloaded: 0,
  atcSessionsDownloaded: 0,
  startedAt: null,
  lastError: null,
  logs: [],
});

const coverage = ref<{ current: CoverageSummary | null; previous: CoverageSummary | null }>({
  current: null,
  previous: null,
});

const divisionEvents = ref<DivisionEvent[]>([]);
const newEvent = reactive({
  name: '',
  startTime: `${props.config.year}-07-18T14:00:00Z`,
  endTime: `${props.config.year}-07-18T22:00:00Z`,
});
const newEventAirports = ref('SBGR');

const coverageBuckets = computed(() => [
  { label: `Ano Atual — ${localConfig.year}`, data: coverage.value.current },
  { label: `Ano Anterior — ${localConfig.previousYear}`, data: coverage.value.previous },
]);

let pollTimer: number | null = null;

function updateYear(y: number): void {
  localConfig.year = y;
  localConfig.previousYear = y - 1;
}

async function applyApiBase(): Promise<void> {
  checkingApi.value = true;
  try {
    api.setApiBase(customApiBase.value);
    const mode = await api.detectMode(true);
    emit('mode-changed', mode);
    if (mode === 'backend') {
      showSnackbar({ color: 'success', message: 'Backend StatSim conectado com sucesso!' });
      await loadInitial();
    } else {
      showSnackbar({ color: 'warning', message: 'Nenhuma API respondeu neste endereço. Continuando em modo estático.' });
    }
  } finally {
    checkingApi.value = false;
  }
}

function downloadStateJson(): void {
  const blob = new Blob([JSON.stringify(props.currentState, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `retrospectiva-${props.currentState.config.year}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  showSnackbar({ color: 'success', message: 'Snapshot JSON exportado!' });
}

function handleJsonImport(e: Event): void {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result)) as RetrospectivaState;
      if (!parsed || !Array.isArray(parsed.slides) || parsed.slides.length === 0) {
        throw new Error('JSON inválido: lista de slides ausente.');
      }
      emit('import-state', parsed);
    } catch (err) {
      showSnackbar({ color: 'danger', message: `Erro ao importar JSON: ${String(err)}` });
    } finally {
      input.value = '';
    }
  };
  reader.readAsText(file);
}

async function loadInitial(): Promise<void> {
  if (props.runtimeMode !== 'backend') return;
  try {
    const s = await api.getSettings();
    settings.value = s;
    apiUrlInput.value = s.apiUrl;
    windowHoursInput.value = String(s.flightWindowHours);
    concurrencyInput.value = String(s.concurrency);
    await Promise.all([refreshSyncStatus(), refreshCoverage(), refreshEvents()]);
  } catch (err) {
    console.error(err);
  }
}

async function refreshSyncStatus(): Promise<void> {
  if (props.runtimeMode !== 'backend') return;
  syncStatus.value = await api.getSyncStatus();
}

async function refreshCoverage(): Promise<void> {
  if (props.runtimeMode !== 'backend') return;
  coverage.value = await api.getCoverage({ ...localConfig });
}

async function refreshEvents(): Promise<void> {
  if (props.runtimeMode !== 'backend') return;
  const res = await api.listEvents();
  divisionEvents.value = res.events;
}

async function saveSettings(): Promise<void> {
  savingSettings.value = true;
  try {
    const payload: { apiKey?: string; apiUrl: string; flightWindowHours: number; concurrency: number } = {
      apiUrl: apiUrlInput.value,
      flightWindowHours: Number(windowHoursInput.value || 6),
      concurrency: Number(concurrencyInput.value || 3),
    };
    if (apiKeyInput.value.trim()) {
      payload.apiKey = apiKeyInput.value.trim();
    }
    settings.value = await api.updateSettings(payload);
    apiKeyInput.value = '';
    showSnackbar({ color: 'success', message: 'Configurações do StatSim salvas!' });
  } catch (err) {
    showSnackbar({ color: 'danger', message: String(err) });
  } finally {
    savingSettings.value = false;
  }
}

async function runConnectionTest(): Promise<void> {
  testingConnection.value = true;
  connectionTestResult.value = null;
  try {
    if (apiKeyInput.value.trim()) {
      await saveSettings();
    }
    connectionTestResult.value = await api.testStatsim();
  } catch (err) {
    connectionTestResult.value = { ok: false, message: String(err) };
  } finally {
    testingConnection.value = false;
  }
}

async function launchSync(kind: 'flights' | 'atc' | 'both'): Promise<void> {
  try {
    const res = await api.startSync({
      config: { ...localConfig },
      kind,
      force: forceRedownload.value,
    });
    showSnackbar({ color: res.started ? 'info' : 'warning', message: res.message });
    await refreshSyncStatus();
  } catch (err) {
    showSnackbar({ color: 'danger', message: String(err) });
  }
}

async function cancelSync(): Promise<void> {
  await api.stopSync();
  await refreshSyncStatus();
}

async function runImportAirports(): Promise<void> {
  importingAirports.value = true;
  try {
    const res = await api.importOurAirports();
    if (res.ok) {
      showSnackbar({ color: 'success', message: `${res.imported} aeródromos brasileiros importados do OurAirports.` });
    } else {
      showSnackbar({ color: 'danger', message: res.error ?? 'Erro ao importar aeródromos.' });
    }
  } finally {
    importingAirports.value = false;
  }
}

async function syncVatsimEvents(): Promise<void> {
  syncingVatsimEvents.value = true;
  try {
    const res = await api.syncVatsimEvents();
    if (res.ok) {
      showSnackbar({ color: 'success', message: `${res.synced ?? 0} eventos BRZ sincronizados do my.vatsim.net.` });
      await refreshEvents();
    } else {
      showSnackbar({ color: 'danger', message: res.error ?? 'Falha ao buscar eventos.' });
    }
  } finally {
    syncingVatsimEvents.value = false;
  }
}

async function addSingleEvent(): Promise<void> {
  if (!newEvent.name.trim()) return;
  const airports = newEventAirports.value
    .split(/[\s,;]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  await api.saveEvent({
    year: new Date(newEvent.startTime).getUTCFullYear() || localConfig.year,
    name: newEvent.name.trim(),
    startTime: newEvent.startTime,
    endTime: newEvent.endTime,
    airports,
  });
  newEvent.name = '';
  await refreshEvents();
  showSnackbar({ color: 'success', message: 'Evento salvo na base local.' });
}

async function removeEvent(id: number): Promise<void> {
  await api.deleteEvent(id);
  await refreshEvents();
}

function triggerRecalculate(): void {
  emit('recalculate', { ...localConfig }, { ...localEvents });
}

onMounted(() => {
  void loadInitial();
  pollTimer = window.setInterval(async () => {
    if (props.runtimeMode !== 'backend') return;
    const wasRunning = syncStatus.value.running;
    await refreshSyncStatus();
    if (syncStatus.value.running || wasRunning) {
      await refreshCoverage();
    }
  }, 2500);
});

onBeforeUnmount(() => {
  if (pollTimer !== null) clearInterval(pollTimer);
});
</script>
