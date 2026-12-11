<template>
  <main class="page-container pdf-import-page">
    <div class="import-heading">
      <div><span class="eyebrow">Relatórios → publicação</span><h1>Seus dados. Prontos para virar cards.</h1><p>Importe os PDFs da atividade brasileira, confira a leitura e monte a retrospectiva.</p></div>
      <div class="backup-actions"><FluxSecondaryButton icon-leading="download" label="Backup JSON" size="small" @click="downloadBackup" /><FluxSecondaryButton icon-leading="upload" label="Restaurar backup" size="small" :disabled="busy" @click="jsonInput?.click()" /><input ref="jsonInput" type="file" accept=".json,application/json" hidden @change="restoreBackup" /></div>
    </div>

    <div class="import-start-grid">
      <section class="upload-panel" :class="{ 'is-dragging': dragging, 'is-busy': busy }" @dragover.prevent="dragging=!busy" @dragleave.prevent="dragging=false" @drop.prevent="onDrop">
        <span class="upload-icon"><FluxIcon name="upload" :size="28" /></span>
        <h2>{{ busy ? 'Lendo seus relatórios' : 'Arraste os PDFs para cá' }}</h2>
        <p>Até sete arquivos por importação. Um relatório de cada tipo, com o mesmo período.</p>
        <label class="pdf-select-button" :class="{disabled:busy}" for="pdf-files">{{ busy ? 'Leitura em andamento…' : 'Selecionar PDFs' }}</label>
        <input id="pdf-files" class="visually-hidden" type="file" accept=".pdf,application/pdf" multiple :disabled="busy" @change="onFileInput" />
        <span class="upload-note">Os arquivos são lidos neste navegador. Até 50 MB e 40 páginas por PDF.</span>
        <div v-if="busy && progress" class="import-progress" role="status" aria-live="polite">
          <div><strong>{{ progress.fileName }}</strong><span>{{ progress.fileIndex }}/{{ progress.fileCount }}</span></div>
          <progress :value="progressValue" max="100" :aria-label="progress.message" />
          <p>{{ progress.message }}<template v-if="progress.pages"> · Página {{ progress.page }} de {{ progress.pages }}</template></p>
          <button class="text-button" @click="abort?.abort()">Cancelar leitura</button>
        </div>
      </section>
      <section class="report-checklist" aria-label="Modelos de relatório">
        <div class="checklist-header"><h2>Os sete relatórios</h2><span>{{ reports.length }}/7 lidos</span></div>
        <div v-for="(title,kind) in REPORT_TITLES" :key="kind" class="report-check-row">
          <FluxIcon :name="reports.some(r=>r.kind===kind)?'circle-check':'circle-info'" :size="16" /><span>{{ title }}</span><small>{{ reports.some(r=>r.kind===kind)?'Lido':'Opcional' }}</small>
        </div>
        <p>Comece pela Visão geral para reconhecer o período. Você também pode importar apenas os relatórios que tiver.</p>
      </section>
    </div>

    <div v-if="errors.length" class="import-errors" role="alert"><strong>Alguns arquivos não puderam ser lidos</strong><ul><li v-for="error in errors" :key="error">{{ error }}</li></ul><p>Você pode continuar com os relatórios válidos ou selecionar novamente os arquivos.</p></div>
    <p v-if="message" class="import-message" role="status">{{ message }}</p>

    <template v-if="reports.length && !busy">
      <section class="import-review-header">
        <div><span class="eyebrow">Conferência da leitura</span><h2>{{ extractedCount }} valores encontrados</h2><p>Abra o PDF na página indicada para conferir. Corrija os valores ou remova uma linha que não esteja legível.</p></div>
        <span class="ocr-tag">{{ reports.some(r=>r.method!=='text') ? 'Leitura de imagens com OCR' : 'Texto selecionável' }}</span>
      </section>

      <section v-for="report in reports" :key="report.id" class="report-review-card">
        <header><div><h3>{{ REPORT_TITLES[report.kind] }}</h3><p>{{ report.fileName }} · {{ report.pages }} páginas</p></div><a v-if="sourceUrls[report.id]" :href="sourceUrls[report.id]" target="_blank" rel="noopener noreferrer" class="source-link">Abrir PDF ↗</a></header>
        <div class="report-notes"><p v-for="warning in report.warnings" :key="warning">{{ warning }}</p></div>
        <div v-if="report.metrics.length" class="metric-review-grid">
          <label v-for="m in report.metrics" :key="m.id" class="metric-review-field" :class="{'low-confidence':m.source.confidence<80}">
            <span>{{ m.label }}</span><div><input v-model.number="m.value" type="number" :step="m.unit==='count'?1:'any'" :min="m.id.includes('ChangePct')?undefined:0" :aria-label="`${REPORT_TITLES[report.kind]}: ${m.label}`" @input="reviewed=false" /><span>{{ m.unit==='percent'?'%':m.unit==='hours'?'h':'' }}</span></div>
            <small>{{ m.source.confidence < 80 ? 'Conferência necessária · ' : '' }}Página {{ m.source.page }}<a v-if="sourceUrls[report.id]" :href="`${sourceUrls[report.id]}#page=${m.source.page}`" target="_blank" rel="noopener noreferrer">Ver origem ↗</a></small>
          </label>
        </div>
        <details v-if="report.airports.length" class="review-table-details"><summary>{{ report.airports.length }} aeroportos · conferir movimentos</summary><div class="review-table-scroll"><table><thead><tr><th>Aeroporto</th><th>UF</th><th>Movimentos</th><th>Origem</th><th></th></tr></thead><tbody><tr v-for="(row,i) in report.airports" :key="i"><td><input v-model="row.icao" :aria-label="`Aeroporto ${i+1}`" maxlength="4" @input="reviewed=false" /></td><td><input v-model="row.uf" :aria-label="`UF ${row.icao}`" maxlength="2" @input="reviewed=false" /></td><td><input v-model.number="row.movements" type="number" min="0" step="1" :aria-label="`Movimentos ${row.icao}`" @input="reviewed=false" /></td><td><a :href="`${sourceUrls[report.id]}#page=${row.source.page}`" target="_blank" rel="noopener noreferrer">Pág. {{ row.source.page }} ↗</a></td><td><button class="text-button" :aria-label="`Remover ${row.icao}`" @click="report.airports.splice(i,1);reviewed=false">Remover</button></td></tr></tbody></table></div></details>
        <details v-if="report.positions.length" class="review-table-details"><summary>{{ report.positions.length }} posições ATC · conferir horas</summary><div class="review-table-scroll"><table><thead><tr><th>Posição</th><th>Horas</th><th>Origem</th><th></th></tr></thead><tbody><tr v-for="(row,i) in report.positions" :key="i"><td><input v-model="row.callsign" :aria-label="`Posição ${i+1}`" @input="reviewed=false" /></td><td><input v-model.number="row.hours" type="number" min="0" step="any" :aria-label="`Horas ${row.callsign}`" @input="reviewed=false" /></td><td><a :href="`${sourceUrls[report.id]}#page=${row.source.page}`" target="_blank" rel="noopener noreferrer">Pág. {{ row.source.page }} ↗</a><small v-if="row.source.confidence<80"> Conferir leitura</small></td><td><button class="text-button" :aria-label="`Remover ${row.callsign}`" @click="report.positions.splice(i,1);reviewed=false">Remover</button></td></tr></tbody></table></div></details>
        <details v-if="report.routes.length" class="review-table-details"><summary>{{ report.routes.length }} rotas · conferir voos</summary><div class="review-table-scroll"><table><thead><tr><th>Origem</th><th>Destino</th><th>Voos</th><th>Fonte</th><th></th></tr></thead><tbody><tr v-for="(row,i) in report.routes" :key="i"><td><input v-model="row.origin" :aria-label="`Origem da rota ${i+1}`" maxlength="4" @input="reviewed=false" /></td><td><input v-model="row.destination" :aria-label="`Destino da rota ${i+1}`" maxlength="4" @input="reviewed=false" /></td><td><input v-model.number="row.flights" type="number" min="0" step="1" :aria-label="`Voos ${row.origin} ${row.destination}`" @input="reviewed=false" /></td><td><a :href="`${sourceUrls[report.id]}#page=${row.source.page}`" target="_blank" rel="noopener noreferrer">Pág. {{ row.source.page }} ↗</a><small v-if="row.source.confidence<80"> Conferir leitura</small></td><td><button class="text-button" :aria-label="`Remover rota ${i+1}`" @click="report.routes.splice(i,1);reviewed=false">Remover</button></td></tr></tbody></table></div></details>
        <p v-if="!report.metrics.length&&!report.airports.length&&!report.positions.length&&!report.routes.length" class="report-no-values">Relatório reconhecido, mas nenhum valor foi lido com estrutura suficiente. Confira se o PDF contém tabelas completas ou indicadores numéricos.</p>
      </section>

      <section class="apply-report-panel">
        <div><h2>Preencher os cards</h2><p>Uma nova aplicação recria os textos e valores da edição. Salve um backup se quiser guardar suas alterações atuais.</p></div>
        <div class="import-config-grid">
          <label>Ano<input v-model.number="config.year" type="number" min="2000" max="2100" @input="reviewed=false" /></label>
          <label>Início do período<input v-model="config.startDate" type="date" @input="reviewed=false" /></label>
          <label>Fim do período<input v-model="config.endDate" type="date" @input="reviewed=false" /></label>
          <label>Temas dos cards<select v-model="cardSet" @change="reviewed=false"><option value="original">Manter os 15 temas originais</option><option value="reports">15 temas dos relatórios</option></select></label>
        </div>
        <p class="card-coverage-summary"><strong>{{ candidateReady }}/15 cards</strong> têm os dados necessários. {{ cardSet==='original'?'Os temas sem dados ficarão pendentes para edição manual.':'Os temas incluem cobertura, equipe, dias de pico e qualidade dos dados.' }}</p>
        <details class="preview-card-list"><summary>Ver como os cards serão preenchidos</summary><ol><li v-for="slide in candidate.slides" :key="slide.id"><span>{{ slide.shortLabel }}</span><strong>{{ slide.dataSource==='pdf'?slide.hero:'Pendente' }}</strong><small v-if="slide.dataSource!=='pdf'">{{ slide.missingData.join(' ') }}</small></li></ol></details>
        <div v-if="validationErrors.length" class="validation-errors" role="alert"><p v-for="error in validationErrors" :key="error">{{ error }}</p></div>
        <label class="review-confirmation"><input v-model="reviewed" type="checkbox" /><span>Conferi os valores, as tabelas e o período de todos os relatórios deste lote.</span></label>
        <button class="vat-primary-pill apply-button" :disabled="!reviewed || !!validationErrors.length || !candidateReady" @click="applyReports"><FluxIcon name="wand-magic-sparkles" :size="16" />Aplicar aos 15 cards</button>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import { FluxIcon, FluxSecondaryButton, showSnackbar } from '@flux-ui/components';
import { REPORT_TITLES, type ImportedReport } from '@shared/reports';
import type { PeriodConfig, RetrospectivaState } from '@shared/types';
import { importPdfFiles, type ImportProgress } from '@/lib/pdfImport';
import { buildSlidesFromReports, validateReportBatch } from '@/lib/reportSlides';
import { parseEditionJson } from '@/lib/editionStorage';
const props=defineProps<{currentState:RetrospectivaState}>();
const emit=defineEmits<{apply:[state:RetrospectivaState];busy:[busy:boolean]}>();
const reports=ref<ImportedReport[]>([]),errors=ref<string[]>([]),busy=ref(false),dragging=ref(false),reviewed=ref(false),message=ref('');
const progress=ref<ImportProgress|null>(null),jsonInput=ref<HTMLInputElement|null>(null);
const sourceUrls=ref<Record<string,string>>({});
const cardSet=ref<RetrospectivaState['cardSet']>('original');
const config=reactive<PeriodConfig>({year:new Date().getFullYear(),startDate:'',endDate:'',sourceLabel:'VATSIM Brasil (PDF)'});
let abort:AbortController|null=null;
const progressValue=computed(()=>progress.value?((progress.value.fileIndex-1+(progress.value.pages?progress.value.page/progress.value.pages:0))/progress.value.fileCount)*100:0);
const extractedCount=computed(()=>reports.value.reduce((n,r)=>n+r.metrics.length+r.airports.length+r.positions.length+r.routes.length,0));
const validationErrors=computed(()=>validateReportBatch(reports.value,config));
const candidate=computed(()=>buildSlidesFromReports({reports:reports.value,importedAt:new Date().toISOString(),reviewed:false},{...config},cardSet.value));
const candidateReady=computed(()=>candidate.value.slides.filter(s=>s.dataSource==='pdf').length);
function releaseSources(){Object.values(sourceUrls.value).forEach(URL.revokeObjectURL);sourceUrls.value={};}
async function readFiles(files:File[]){
 if(busy.value||!files.length)return;
 busy.value=true;emit('busy',true);reviewed.value=false;errors.value=[];message.value='';progress.value=null;abort=new AbortController();
 try{
  const result=await importPdfFiles(files,p=>progress.value=p,abort.signal);
  releaseSources();reports.value=result.reports;errors.value=result.errors;
  for(const r of reports.value){const file=files.find(f=>f.name===r.fileName);if(file)sourceUrls.value[r.id]=URL.createObjectURL(file);}
  const overview=reports.value.find(r=>r.startDate&&r.endDate);const withYear=reports.value.find(r=>r.year);
  config.year=overview?.year??withYear?.year??new Date().getFullYear();config.startDate=overview?.startDate??'';config.endDate=overview?.endDate??'';
  if(!reports.value.length&&!errors.value.length)message.value='Nenhum dado foi encontrado. Selecione os relatórios novamente.';
 }catch(err){if(err instanceof DOMException&&err.name==='AbortError')message.value='Leitura cancelada. A edição atual foi preservada.';else errors.value=[err instanceof Error?err.message:String(err)];}
 finally{busy.value=false;emit('busy',false);abort=null;}
}
function onFileInput(e:Event){const input=e.target as HTMLInputElement;const files=Array.from(input.files??[]);input.value='';void readFiles(files);}
function onDrop(e:DragEvent){dragging.value=false;void readFiles(Array.from(e.dataTransfer?.files??[]));}
function applyReports(){if(!reviewed.value||validationErrors.value.length||!candidateReady.value)return;const batch={reports:JSON.parse(JSON.stringify(reports.value)) as ImportedReport[],importedAt:new Date().toISOString(),reviewed:true};emit('apply',buildSlidesFromReports(batch,{...config},cardSet.value,props.currentState.slides));}
function downloadBackup(){const url=URL.createObjectURL(new Blob([JSON.stringify(props.currentState,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`retrospectiva-${props.currentState.config.year}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function restoreBackup(e:Event){const input=e.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file)return;try{if(file.size>20*1024*1024)throw new Error('O backup excede 20 MB.');emit('apply',parseEditionJson(await file.text()));}catch(err){showSnackbar({color:'danger',message:String(err)});}}
onBeforeUnmount(()=>{abort?.abort();releaseSources();});
</script>
