import test from 'node:test';
import { abortable } from '../src/lib/abortable';
import assert from 'node:assert/strict';
import { identifyReport, parseReport, parseReportNumber } from '../src/lib/reportParser';
import { buildSlidesFromReports, createEmptyState, validateReportBatch } from '../src/lib/reportSlides';
import { parseEditionJson, validateEdition } from '../src/lib/editionStorage';
import type { ImportedReport, MetricId, PdfPageText, PdfWord, ReportKind, ReportMetric, SourceReference } from '../shared/reports';
import type { PeriodConfig } from '../shared/types';

const config: PeriodConfig = { year:2026,startDate:'2026-01-01',endDate:'2026-12-09',sourceLabel:'VATSIM Brasil (PDF)' };
test('cancellation settles even if the OCR job never settles', async () => {
 const controller = new AbortController();
 const pending = abortable(new Promise<void>(() => {}), controller.signal);
 controller.abort();
 await assert.rejects(pending, { name: 'AbortError' });
 await assert.rejects(abortable(Promise.resolve(1), controller.signal), {name:'AbortError'});
});
const source: SourceReference = {reportId:'sample',fileName:'relatorio.pdf',page:1,label:'Indicador',method:'ocr',confidence:95};
function metric(id:MetricId,value:number,unit:ReportMetric['unit']='count'):ReportMetric {return {id,value,unit,label:id,source};}
function report(kind:ReportKind,metrics:ReportMetric[]=[]):ImportedReport {return {id:kind,fileName:`${kind}.pdf`,kind,pages:1,method:'ocr',metrics,airports:[],positions:[],routes:[],warnings:[]};}
function page(text:string):PdfPageText {return {page:1,width:600,height:842,text,words:[],method:'text'};}
function words(text:string,x:number,y:number,height=12):PdfWord[] {let cursor=x;return text.split(' ').map(text=>{const width=text.length*(height===12?6:10);const w={text,x0:cursor,y0:y,x1:cursor+width,y1:y+height,confidence:96};cursor+=width+6;return w;});}
function fullReports():ImportedReport[] {
 const overview=report('overview',[metric('atcHours',4836,'hours'),metric('atcSessions',2928),metric('controllers',133),metric('activePositions',119),metric('movements',190473),metric('flights',111025),metric('domesticFlights',79448),metric('pilots',9435)]);
 Object.assign(overview,{year:2026,startDate:config.startDate,endDate:config.endDate});
 const coverage=report('coverage',[metric('coveragePct',15.5,'percent')]);
 coverage.airports=[{icao:'SBGR',name:'Guarulhos',uf:'SP',movements:30375,source},{icao:'SBBR',name:'Brasília',uf:'DF',movements:11283,source}];
 const atc=report('atc');atc.positions=[{callsign:'SBXP_APP',hours:653.3,source},{callsign:'SBCW_CTR',hours:481.6,source},{callsign:'SBGR_TWR',hours:371.7,source},{callsign:'SBBR_TWR',hours:77.5,source}];
 const traffic=report('traffic');traffic.routes=[{origin:'SBSP',destination:'SBRJ',flights:4379,source}];
 const trends=report('trends',[metric('annualAtcHours',4796,'hours'),metric('annualFlights',108739),metric('flightChangePct',36,'percent'),metric('eventDays',25),metric('eventDailyMovements',798)]);Object.assign(trends,{year:2026,previousYear:2025});
 return [overview,coverage,atc,traffic,trends,report('team',[metric('newControllers',45)]),report('quality',[metric('shortSessionsPct',12.9,'percent')])];
}

test('numbers: English PDF grouping, Portuguese formatting and decimals',()=>{
 assert.equal(parseReportNumber('190,473','count'),190473);
 assert.equal(parseReportNumber('190.473','count'),190473);
 assert.equal(parseReportNumber('653.3','hours'),653.3);
 assert.equal(parseReportNumber('653,3','hours'),653.3);
 assert.equal(parseReportNumber('4,836','hours'),4836);
 assert.equal(parseReportNumber('15.5%','percent'),15.5);
 assert.equal(parseReportNumber('-33%','percent'),-33);
 assert.equal(parseReportNumber('1.234,5','hours'),1234.5);
 for(const value of ['3…','1O2','NaN','1 2 x','-10','1.2'])assert.equal(parseReportNumber(value,'count'),null);
});

test('recognizes the seven models from content, not filename',()=>{
 const samples: [ReportKind,string][]=[['overview','VATSIM Brasil — Atividade 2026 MOVIMENTOS EM AERÓDROMOS BR'],['traffic','Tráfego Aeródromos Rotas'],['atc','Controle (ATC)'],['coverage','Cobertura (ATC × tráfego)'],['team','Equipe (controladores)'],['trends','Tendências e eventos'],['quality','Qualidade dos dados']];
 for(const[kind,text]of samples)assert.equal(identifyReport([page(text)]),kind);
 assert.throws(()=>parseReport('visao_geral.pdf',[page('Uma fatura sem indicadores')]),/não reconhecido/);
});

test('reads a KPI spatially and keeps period and source page',()=>{
 const p=page('VATSIM Brasil — Atividade 2026 Dados de 01/01/2026 a 09/12/2026 MOVIMENTOS EM AERÓDROMOS BR');
 p.words=[...words('HORAS DE ATC',50,210),...words('4,836',50,230,24),...words('MOVIMENTOS EM AERÓDROMOS BR',50,310),...words('190,473',50,330,24)];
 const result=parseReport('arquivo-renomeado.pdf',[p],'test');
 assert.equal(result.kind,'overview');assert.equal(result.startDate,'2026-01-01');assert.equal(result.endDate,'2026-12-09');
 assert.equal(result.metrics.find(m=>m.id==='atcHours')?.value,4836);
 assert.equal(result.metrics.find(m=>m.id==='movements')?.value,190473);
 assert.equal(result.metrics[0].source.fileName,'arquivo-renomeado.pdf');assert.equal(result.metrics[0].source.page,1);
});

test('traffic airport tables with clipped columns do not become invented totals',()=>{
 const p=page('Tráfego Aeródromos Rotas');
 p.words=[...words('ICAO Aeródromo UF Região Mo',50,110),...words('SBGR Guarulhos SP Sudeste 3',50,135)];
 const result=parseReport('trafego.pdf',[p]);assert.deepEqual(result.airports,[]);
});

test('missing numeric values stay absent instead of becoming zero',()=>{
 const p=page('Qualidade dos dados');p.words=words('SESSÕES DE ATC CURTAS SUSPEITAS',50,150);
 assert.deepEqual(parseReport('qualidade.pdf',[p]).metrics,[]);
});

test('disagreeing OCR passes are flagged even if the crop reports high confidence',()=>{
 const p=page('Qualidade dos dados');
 p.method='ocr';p.words=[...words('CURTAS',50,150),...words('71%',50,170,24)];
 p.readings={'metric:shortSessionsPct':{text:'11%',confidence:96}};
 const result=parseReport('quality.pdf',[p]);
 assert.equal(result.metrics[0].source.confidence,0);
 assert.ok(result.warnings.some(w=>w.includes('divergência')));
});

test('full report set fills 15 adapted cards with single-year metrics and no YoY comparisons',()=>{
 const reports=fullReports();assert.deepEqual(validateReportBatch(reports,config),[]);
 const state=buildSlidesFromReports({reports,reviewed:true,importedAt:'2026-12-10T00:00:00Z'},config,'reports');
 assert.equal(state.slides.length,15);assert.equal(state.slides.filter(s=>s.status==='ready').length,15);
 assert.equal(state.slides.find(s=>s.id==='total-atc-hours')?.hero,'4.836');
 assert.equal(state.slides.find(s=>s.id==='total-aerodrome-movements')?.hero,'190.473');
 assert.equal(state.slides.find(s=>s.id==='total-flights')?.hero,'111.025');
 assert.match(state.slides.find(s=>s.id==='total-flights')!.body,/79\.448/);
 assert.match(state.slides.find(s=>s.id==='total-flights')!.body,/31\.577/);
 assert.match(state.slides.find(s=>s.id==='event-peak-days')!.body,/dias de pico/);
 assert.ok(state.slides.every(s=>s.sources.length>0));
 assert.ok(state.slides.every(s=>!/2025|ano anterior|ano passado|comparativo anual/i.test(`${s.hero} ${s.subtitle} ${s.body} ${s.footnote}`)));
 assert.ok(state.slides.find(s=>s.id==='top-airports')!.airportBars!.every(b=>b.pctChange===undefined));
});

test('original topics fill single-year cards and retain only unsupported ones as pending',()=>{
 const state=buildSlidesFromReports({reports:fullReports(),reviewed:true,importedAt:''},config,'original');
 for(const id of ['top-international-pair','top-aircraft-hub','avg-movements-per-event','most-controlled-aerodrome']){
  const slide=state.slides.find(s=>s.id===id)!;assert.equal(slide.status,'pending');assert.equal(slide.hero,'—');assert.ok(slide.missingData.length);
 }
 assert.equal(state.slides.find(s=>s.id==='top-airports')?.hero,'TOP 2');
 assert.equal(state.slides.find(s=>s.id==='top-tower-se')?.hero,'SBGR');
 assert.equal(state.slides.find(s=>s.id==='total-flights')?.hero,'111.025');
 assert.equal(state.slides.find(s=>s.id==='busiest-airport')?.hero,'SBGR');
 assert.ok(state.slides.every(s=>!/2025|ano anterior|ano passado|comparativo anual/i.test(`${s.hero} ${s.subtitle} ${s.body} ${s.footnote}`)));
});

test('unreviewed and empty imports cannot mark any card ready',()=>{
 const state=buildSlidesFromReports({reports:fullReports(),reviewed:false,importedAt:''},config,'reports');
 assert.ok(state.slides.every(s=>s.status==='pending'));
 assert.ok(createEmptyState().slides.every(s=>s.hero==='—'&&s.status==='pending'));
});

test('incompatible years, duplicate reports and invalid periods are rejected',()=>{
 const reports=fullReports();reports[0].year=2025;assert.match(validateReportBatch(reports,config).join(' '),/2025/);
 assert.ok(validateReportBatch([report('quality'),report('quality')],config).length);
 assert.ok(validateReportBatch([report('quality')],{...config,endDate:'2026-02-31'}).length);
 assert.ok(validateReportBatch([report('quality')],{...config,endDate:'2025-12-01'}).length);
 assert.ok(validateReportBatch([],config).length);
});

test('readings that are negative, nonnumeric or conflicting must be corrected',()=>{
 const r=report('overview',[metric('movements',-1)]);assert.ok(validateReportBatch([r],config).length);
 r.metrics[0].value=Number.NaN;assert.ok(validateReportBatch([r],config).length);
 const a=report('atc');a.positions=[{callsign:'SBGR_TWR',hours:10,source}];const b=report('coverage');b.positions=[{callsign:'SBGR_TWR',hours:100,source}];
 assert.match(validateReportBatch([a,b],config).join(' '),/horas diferentes/);
});

test('JSON backup round trip preserves provenance and rejects malformed cards',()=>{
 const state=buildSlidesFromReports({reports:fullReports(),reviewed:true,importedAt:''},config,'reports');
 assert.deepEqual(parseEditionJson(JSON.stringify(state)),state);
 assert.throws(()=>parseEditionJson('{bad'),/JSON válido/);
 assert.throws(()=>validateEdition({slides:[{}]}),/Backup inválido/);
 const invalid=structuredClone(state);invalid.slides[0].photoUrl='javascript:alert(1)';assert.throws(()=>validateEdition(invalid),/foto/);
 invalid.slides[0].photoUrl=undefined;invalid.slides[0].airportBars![0].movements=Infinity;assert.throws(()=>validateEdition(invalid),/Gráfico/);
});
