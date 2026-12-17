<template>
  <FluxPane>
    <FluxPaneHeader
      icon="sliders"
      :title="`${String(slide.order).padStart(2, '0')} — ${slide.shortLabel}`"
      subtitle="Edição manual em tempo real (Instagram 1080×1920 e Discord 1600×900)"
    >
      <template #after>
        <div style="display: inline-flex; align-items: center; gap: 6px;">
          <span class="day-pill mono" :class="`day-${slide.scheduleDay}`">Dia {{ slide.scheduleDay }}</span>
          <FluxBadge color="info" :label="`${String(slide.order).padStart(2, '0')}.png`" colored size="small" />
        </div>
      </template>
    </FluxPaneHeader>

    <FluxPaneBody>
      <div class="form-stack">
        <!-- Common metadata -->
        <div class="form-grid-2">
          <FluxFormField label="Categoria superior">
            <FluxFormInput
              :model-value="slide.kicker"
              @update:model-value="(v) => patch({ kicker: String(v ?? '') })"
            />
          </FluxFormField>

          <FluxFormField label="Nome do arquivo (slug)">
            <FluxFormInput
              :model-value="slide.slug"
              @update:model-value="(v) => patch({ slug: String(v ?? '') })"
            />
          </FluxFormField>
        </div>

        <FluxFormField label="Dia de publicação no cronograma">
          <select class="num-input" :value="slide.scheduleDay" @change="onScheduleDayChange">
            <option :value="1">Dia 1 · Panorama & Aeroportos</option>
            <option :value="2">Dia 2 · Malha Aérea & Rotas</option>
            <option :value="3">Dia 3 · Pilotos & Frota</option>
            <option :value="4">Dia 4 · Controle ATC & Recordes</option>
            <option :value="5">Dia 5 · Equipe, Treinamento & Fim</option>
          </select>
        </FluxFormField>

        <!-- 01: COVER -->
        <template v-if="slide.kind === 'cover'">
          <div class="form-grid-2">
            <FluxFormField label="Título principal (branco)">
              <FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Ano em destaque (amarelo)">
              <FluxFormInput :model-value="slide.heroYear" @update:model-value="(v) => patch({ heroYear: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Texto de abertura">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="3" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Destaque da Cadência Diária</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Selo (amarelo)">
              <FluxFormInput :model-value="slide.cadenceKicker" @update:model-value="(v) => patch({ cadenceKicker: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Título da cadência">
              <FluxFormInput :model-value="slide.cadenceTitle" @update:model-value="(v) => patch({ cadenceTitle: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Descrição da cadência">
            <FluxFormTextArea :model-value="slide.cadenceDetail" :rows="2" @update:model-value="(v) => patch({ cadenceDetail: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Capítulos da Série (até 5)</FluxDivider>
          <FluxFormField label="Cabeçalho da trilha">
            <FluxFormInput :model-value="slide.chaptersTitle" @update:model-value="(v) => patch({ chaptersTitle: String(v ?? '') })" />
          </FluxFormField>
          <div class="bars-editor-list">
            <div v-for="(ch, idx) in slide.chapters" :key="idx" class="chapter-editor-row">
              <div class="row-grid-corridor">
                <input class="mini-input" :value="ch.title" placeholder="Título do capítulo" @input="updateList('chapters', idx, { title: strVal($event) })" />
                <input class="mini-input mono" maxlength="8" :value="ch.number" placeholder="DIA 1" @input="updateList('chapters', idx, { number: strVal($event) })" />
              </div>
              <input class="mini-input" :value="ch.description" placeholder="Resumo curto" @input="updateList('chapters', idx, { description: strVal($event) })" />
            </div>
          </div>
          <FluxFormField label="Chamada inferior (ciano)">
            <FluxFormInput :model-value="slide.ctaLine" @update:model-value="(v) => patch({ ctaLine: String(v ?? '') })" />
          </FluxFormField>
          <FluxFormField label="Rodapé personalizado">
            <FluxFormInput :model-value="slide.footerOverride ?? ''" @update:model-value="(v) => patch({ footerOverride: String(v ?? '') })" />
          </FluxFormField>
        </template>

        <!-- 02: PANORAMA -->
        <template v-else-if="slide.kind === 'panorama'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1 (branco)">
              <FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Título linha 2 (amarelo)">
              <FluxFormInput :model-value="slide.titleLine2" @update:model-value="(v) => patch({ titleLine2: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Indicador Principal</FluxDivider>
          <FluxFormField label="Rótulo do destaque">
            <FluxFormInput :model-value="slide.heroLabel" @update:model-value="(v) => patch({ heroLabel: String(v ?? '') })" />
          </FluxFormField>
          <div class="form-grid-2">
            <FluxFormField label="Total de movimentos">
              <input class="num-input" type="number" :value="slide.totalMovements" @input="numPatch('totalMovements', $event)" />
            </FluxFormField>
            <FluxFormField label="Aeródromos ativos">
              <input class="num-input" type="number" :value="slide.totalAerodromes" @input="numPatch('totalAerodromes', $event)" />
            </FluxFormField>
          </div>
          <FluxDivider>4 Indicadores do Painel</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Total de voos">
              <input class="num-input" type="number" :value="slide.totalFlights" @input="numPatch('totalFlights', $event)" />
            </FluxFormField>
            <FluxFormField label="Pilotos distintos">
              <input class="num-input" type="number" :value="slide.totalPilots" @input="numPatch('totalPilots', $event)" />
            </FluxFormField>
            <FluxFormField label="Voos domésticos">
              <input class="num-input" type="number" :value="slide.domesticFlights" @input="numPatch('domesticFlights', $event)" />
            </FluxFormField>
            <FluxFormField label="Voos internacionais">
              <input class="num-input" type="number" :value="slide.internationalFlights" @input="numPatch('internationalFlights', $event)" />
            </FluxFormField>
            <FluxFormField label="Horas de ATC">
              <input class="num-input" type="number" :value="slide.totalAtcHours" @input="numPatch('totalAtcHours', $event)" />
            </FluxFormField>
            <FluxFormField label="Sessões de ATC">
              <input class="num-input" type="number" :value="slide.totalAtcSessions" @input="numPatch('totalAtcSessions', $event)" />
            </FluxFormField>
            <FluxFormField label="Controladores ativos">
              <input class="num-input" type="number" :value="slide.totalControllers" @input="numPatch('totalControllers', $event)" />
            </FluxFormField>
            <FluxFormField label="Posições ativas">
              <input class="num-input" type="number" :value="slide.activePositions" @input="numPatch('activePositions', $event)" />
            </FluxFormField>
          </div>
        </template>

        <!-- 02: TOP 12 AEROPORTOS -->
        <template v-else-if="slide.kind === 'top-airports'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1 (branco)">
              <FluxFormInput :model-value="slide.titleLine1Before" @update:model-value="(v) => patch({ titleLine1Before: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Destaque amarelo">
              <FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Título linha 2">
            <FluxFormInput :model-value="slide.titleLine2" @update:model-value="(v) => patch({ titleLine2: String(v ?? '') })" />
          </FluxFormField>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <div class="form-grid-2">
            <FluxFormField label="Parcela Top 5 (%)">
              <input class="num-input" type="number" step="0.1" :value="slide.top5SharePct" @input="numPatch('top5SharePct', $event)" />
            </FluxFormField>
            <FluxFormField label="Total de aeródromos">
              <input class="num-input" type="number" :value="slide.totalAerodromes" @input="numPatch('totalAerodromes', $event)" />
            </FluxFormField>
          </div>
          <FluxDivider>Ranking de Aeroportos (até 12)</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(row, idx) in slide.airports" :key="idx" class="row-grid-airport">
              <input class="mini-input mono" :value="row.icao" maxlength="4" placeholder="ICAO" @input="updateList('airports', idx, { icao: strVal($event).toUpperCase() })" />
              <input class="mini-input" :value="row.city" placeholder="Cidade" @input="updateList('airports', idx, { city: strVal($event) })" />
              <input class="mini-input mono" :value="row.uf" maxlength="2" placeholder="UF" @input="updateList('airports', idx, { uf: strVal($event).toUpperCase() })" />
              <input class="mini-input mono" type="number" :value="row.movements" placeholder="Mov." @input="updateList('airports', idx, { movements: numVal($event) })" />
              <FluxSecondaryButton icon-leading="trash" size="small" @click="removeFromList('airports', idx)" />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="slide.airports.length < 12"
            icon-leading="plus"
            label="Adicionar aeroporto"
            size="small"
            @click="appendToList('airports', { icao: 'SBXX', city: 'Cidade', uf: 'SP', movements: 3000 })"
          />
        </template>

        <!-- 03: FLIGHT NETWORK -->
        <template v-else-if="slide.kind === 'flight-network'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1 (branco)">
              <FluxFormInput :model-value="slide.titleLine1Before" @update:model-value="(v) => patch({ titleLine1Before: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Destaque amarelo">
              <FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Título linha 2">
            <FluxFormInput :model-value="slide.titleLine2" @update:model-value="(v) => patch({ titleLine2: String(v ?? '') })" />
          </FluxFormField>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Domésticos × Internacionais</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Voos domésticos">
              <input class="num-input" type="number" :value="slide.domesticFlights" @input="numPatch('domesticFlights', $event)" />
            </FluxFormField>
            <FluxFormField label="Voos internacionais">
              <input class="num-input" type="number" :value="slide.internationalFlights" @input="numPatch('internationalFlights', $event)" />
            </FluxFormField>
          </div>
          <FluxDivider>Rota Internacional #1</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Origem (ICAO)">
              <input class="num-input mono" maxlength="4" :value="slide.topIntlRoute.origin" @input="patchNested('topIntlRoute', { origin: strVal($event).toUpperCase() })" />
            </FluxFormField>
            <FluxFormField label="Cidade origem">
              <input class="num-input" :value="slide.topIntlRoute.originCity" @input="patchNested('topIntlRoute', { originCity: strVal($event) })" />
            </FluxFormField>
            <FluxFormField label="Destino (ICAO)">
              <input class="num-input mono" maxlength="4" :value="slide.topIntlRoute.destination" @input="patchNested('topIntlRoute', { destination: strVal($event).toUpperCase() })" />
            </FluxFormField>
            <FluxFormField label="Cidade destino">
              <input class="num-input" :value="slide.topIntlRoute.destinationCity" @input="patchNested('topIntlRoute', { destinationCity: strVal($event) })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Quantidade de voos na rota">
            <input class="num-input" type="number" :value="slide.topIntlRoute.flights" @input="patchNested('topIntlRoute', { flights: numVal($event) })" />
          </FluxFormField>
          <FluxDivider>Top 8 Parceiros Internacionais (peso relativo)</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(p, idx) in slide.partners" :key="idx" class="row-grid-partner">
              <input class="mini-input mono" maxlength="2" :value="p.code" placeholder="AR" @input="updateList('partners', idx, { code: strVal($event).toUpperCase() })" />
              <input class="mini-input" :value="p.name" placeholder="País" @input="updateList('partners', idx, { name: strVal($event) })" />
              <input class="mini-input mono" type="number" min="1" max="100" :value="p.weight" placeholder="%" @input="updateList('partners', idx, { weight: numVal($event) })" />
              <FluxSecondaryButton icon-leading="trash" size="small" @click="removeFromList('partners', idx)" />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="slide.partners.length < 8"
            icon-leading="plus"
            label="Adicionar país"
            size="small"
            @click="appendToList('partners', { code: 'FR', name: 'França', weight: 15 })"
          />
        </template>

        <!-- 04: TOP ROUTES -->
        <template v-else-if="slide.kind === 'top-routes'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1 (branco)">
              <FluxFormInput :model-value="slide.titleLine1Before" @update:model-value="(v) => patch({ titleLine1Before: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Destaque amarelo">
              <FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Título linha 2">
            <FluxFormInput :model-value="slide.titleLine2" @update:model-value="(v) => patch({ titleLine2: String(v ?? '') })" />
          </FluxFormField>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Ponte Aérea (Destaque Bidirecional)</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Origem (ICAO)">
              <input class="num-input mono" maxlength="4" :value="slide.bridge.from" @input="patchNested('bridge', { from: strVal($event).toUpperCase() })" />
            </FluxFormField>
            <FluxFormField label="Destino (ICAO)">
              <input class="num-input mono" maxlength="4" :value="slide.bridge.to" @input="patchNested('bridge', { to: strVal($event).toUpperCase() })" />
            </FluxFormField>
            <FluxFormField label="Cidade origem">
              <input class="num-input" :value="slide.bridge.fromCity" @input="patchNested('bridge', { fromCity: strVal($event) })" />
            </FluxFormField>
            <FluxFormField label="Cidade destino">
              <input class="num-input" :value="slide.bridge.toCity" @input="patchNested('bridge', { toCity: strVal($event) })" />
            </FluxFormField>
            <FluxFormField label="Voos ida (▶)">
              <input class="num-input" type="number" :value="slide.bridge.outboundFlights" @input="patchNested('bridge', { outboundFlights: numVal($event) })" />
            </FluxFormField>
            <FluxFormField label="Voos volta (◀)">
              <input class="num-input" type="number" :value="slide.bridge.inboundFlights" @input="patchNested('bridge', { inboundFlights: numVal($event) })" />
            </FluxFormField>
          </div>
          <FluxDivider>Top 8 Rotas Domésticas</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(r, idx) in slide.routes" :key="idx" class="row-grid-route">
              <input class="mini-input mono" maxlength="4" :value="r.origin" @input="updateList('routes', idx, { origin: strVal($event).toUpperCase() })" />
              <input class="mini-input mono" maxlength="4" :value="r.destination" @input="updateList('routes', idx, { destination: strVal($event).toUpperCase() })" />
              <input class="mini-input" :value="r.label" @input="updateList('routes', idx, { label: strVal($event) })" />
              <input class="mini-input mono" type="number" :value="r.flights" @input="updateList('routes', idx, { flights: numVal($event) })" />
              <FluxSecondaryButton icon-leading="trash" size="small" @click="removeFromList('routes', idx)" />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="slide.routes.length < 8"
            icon-leading="plus"
            label="Adicionar rota"
            size="small"
            @click="appendToList('routes', { origin: 'SBGR', destination: 'SBPA', label: 'Guarulhos → Porto Alegre', flights: 600 })"
          />
          <FluxDivider>Top 3 Corredores Regionais</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(c, idx) in slide.corridors" :key="idx" class="row-grid-corridor">
              <input class="mini-input" :value="c.label" placeholder="Sudeste → Sul" @input="updateList('corridors', idx, { label: strVal($event), shortLabel: strVal($event) })" />
              <input class="mini-input mono" type="number" :value="c.flights" @input="updateList('corridors', idx, { flights: numVal($event) })" />
            </div>
          </div>
        </template>

        <!-- 05: PILOTS & FLEET -->
        <template v-else-if="slide.kind === 'pilots-fleet'">
          <div class="form-grid-2">
            <FluxFormField label="Linha 1 (branco)">
              <FluxFormInput :model-value="slide.titleLine1Before" @update:model-value="(v) => patch({ titleLine1Before: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Linha 1 (amarelo)">
              <FluxFormInput :model-value="slide.titleAccentLine1" @update:model-value="(v) => patch({ titleAccentLine1: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Linha 2 (amarelo)">
              <FluxFormInput :model-value="slide.titleAccentLine2" @update:model-value="(v) => patch({ titleAccentLine2: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Linha 2 (branco)">
              <FluxFormInput :model-value="slide.titleLine2After" @update:model-value="(v) => patch({ titleLine2After: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Frequência dos Pilotos</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Pilotos regulares (%)">
              <input class="num-input" type="number" :value="slide.regularPilotsPct" @input="numPatch('regularPilotsPct', $event)" />
            </FluxFormField>
            <FluxFormField label="Voos dos regulares (%)">
              <input class="num-input" type="number" :value="slide.regularFlightsPct" @input="numPatch('regularFlightsPct', $event)" />
            </FluxFormField>
            <FluxFormField label="Voaram 1 vez (%)">
              <input class="num-input" type="number" :value="slide.oneFlightPilotsPct" @input="numPatch('oneFlightPilotsPct', $event)" />
            </FluxFormField>
            <FluxFormField label="Total de pilotos">
              <input class="num-input" type="number" :value="slide.totalPilots" @input="numPatch('totalPilots', $event)" />
            </FluxFormField>
          </div>
          <FluxDivider>Top 8 Aeronaves (peso visual)</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(ac, idx) in slide.aircraft" :key="idx" class="row-grid-partner">
              <input class="mini-input mono" maxlength="5" :value="ac.icao" @input="updateList('aircraft', idx, { icao: strVal($event).toUpperCase() })" />
              <input class="mini-input" :value="ac.model" @input="updateList('aircraft', idx, { model: strVal($event) })" />
              <input class="mini-input mono" type="number" min="1" max="100" :value="ac.weight" @input="updateList('aircraft', idx, { weight: numVal($event) })" />
              <FluxSecondaryButton icon-leading="trash" size="small" @click="removeFromList('aircraft', idx)" />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="slide.aircraft.length < 8"
            icon-leading="plus"
            label="Adicionar aeronave"
            size="small"
            @click="appendToList('aircraft', { icao: 'E195', model: 'Embraer 195', weight: 30 })"
          />
          <FluxDivider>Top 3 Companhias</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(al, idx) in slide.airlines" :key="idx" class="row-grid-corridor">
              <input class="mini-input mono" maxlength="4" :value="al.icao" @input="updateList('airlines', idx, { icao: strVal($event).toUpperCase() })" />
              <input class="mini-input" :value="al.name" @input="updateList('airlines', idx, { name: strVal($event) })" />
            </div>
          </div>
        </template>

        <!-- 06: ATC RANKING -->
        <template v-else-if="slide.kind === 'atc-ranking'">
          <div class="form-grid-2">
            <FluxFormField label="Destaque amarelo">
              <FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Resto linha 1">
              <FluxFormInput :model-value="slide.titleLine1After" @update:model-value="(v) => patch({ titleLine1After: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Título linha 2">
            <FluxFormInput :model-value="slide.titleLine2" @update:model-value="(v) => patch({ titleLine2: String(v ?? '') })" />
          </FluxFormField>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Top 8 Posições ATC</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(p, idx) in slide.positions" :key="idx" class="row-grid-atc">
              <input class="mini-input mono" :value="p.callsign" @input="updateList('positions', idx, { callsign: strVal($event).toUpperCase() })" />
              <input class="mini-input" :value="p.description" @input="updateList('positions', idx, { description: strVal($event) })" />
              <select class="mini-input mono" :value="p.type" @change="updateList('positions', idx, { type: strVal($event) as AtcPositionType })">
                <option value="APP">APP</option>
                <option value="CTR">CTR</option>
                <option value="TWR">TWR</option>
                <option value="GND">GND</option>
              </select>
              <input class="mini-input mono" type="number" step="0.1" :value="p.hours" placeholder="h" @input="updateList('positions', idx, { hours: numVal($event) })" />
              <input class="mini-input mono" type="number" :value="p.sessions" placeholder="sess" @input="updateList('positions', idx, { sessions: numVal($event) })" />
              <FluxSecondaryButton icon-leading="trash" size="small" @click="removeFromList('positions', idx)" />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="slide.positions.length < 8"
            icon-leading="plus"
            label="Adicionar posição"
            size="small"
            @click="appendToList('positions', { callsign: 'SBSP_TWR', description: 'Torre Congonhas', hours: 130.6, sessions: 104, type: 'TWR' })"
          />
          <FluxDivider>3 Líderes por Camada</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(ld, idx) in slide.leaders" :key="idx" class="row-grid-leader">
              <input class="mini-input mono" :value="ld.icao" maxlength="4" @input="updateList('leaders', idx, { icao: strVal($event).toUpperCase() })" />
              <input class="mini-input mono" :value="ld.callsign" @input="updateList('leaders', idx, { callsign: strVal($event).toUpperCase() })" />
              <input class="mini-input mono" type="number" step="0.1" :value="ld.hours" @input="updateList('leaders', idx, { hours: numVal($event) })" />
              <input class="mini-input mono" type="number" :value="ld.controllers" @input="updateList('leaders', idx, { controllers: numVal($event) })" />
            </div>
          </div>
        </template>

        <!-- 07: AIRSPACE LAYERS -->
        <template v-else-if="slide.kind === 'airspace-layers'">
          <FluxFormField label="Título linha 1">
            <FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" />
          </FluxFormField>
          <div class="form-grid-2">
            <FluxFormField label="Linha 2 (branco)">
              <FluxFormInput :model-value="slide.titleLine2Before" @update:model-value="(v) => patch({ titleLine2Before: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Linha 2 (amarelo)">
              <FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>

          <FluxDivider>Camada 1 — Centro (CTR)</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Posição"><input class="num-input mono" :value="slide.ctr.callsign" @input="patchNested('ctr', { callsign: strVal($event).toUpperCase() })" /></FluxFormField>
            <FluxFormField label="Nome"><input class="num-input" :value="slide.ctr.name" @input="patchNested('ctr', { name: strVal($event) })" /></FluxFormField>
            <FluxFormField label="Atendidos"><input class="num-input" type="number" :value="slide.ctr.handled" @input="patchNested('ctr', { handled: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Horas"><input class="num-input" type="number" step="0.1" :value="slide.ctr.hours" @input="patchNested('ctr', { hours: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Sessões"><input class="num-input" type="number" :value="slide.ctr.sessions" @input="patchNested('ctr', { sessions: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Controladores"><input class="num-input" type="number" :value="slide.ctr.controllers" @input="patchNested('ctr', { controllers: numVal($event) })" /></FluxFormField>
          </div>

          <FluxDivider>Camada 2 — Terminal (APP)</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Posição"><input class="num-input mono" :value="slide.app.callsign" @input="patchNested('app', { callsign: strVal($event).toUpperCase() })" /></FluxFormField>
            <FluxFormField label="Nome"><input class="num-input" :value="slide.app.name" @input="patchNested('app', { name: strVal($event) })" /></FluxFormField>
            <FluxFormField label="Atendidos"><input class="num-input" type="number" :value="slide.app.handled" @input="patchNested('app', { handled: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Horas"><input class="num-input" type="number" step="0.1" :value="slide.app.hours" @input="patchNested('app', { hours: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Sessões"><input class="num-input" type="number" :value="slide.app.sessions" @input="patchNested('app', { sessions: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Controladores"><input class="num-input" type="number" :value="slide.app.controllers" @input="patchNested('app', { controllers: numVal($event) })" /></FluxFormField>
          </div>

          <FluxDivider>Camada 3 — Aeródromo (DEL + GND + TWR)</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="ICAO"><input class="num-input mono" maxlength="4" :value="slide.aerodrome.icao" @input="patchNested('aerodrome', { icao: strVal($event).toUpperCase() })" /></FluxFormField>
            <FluxFormField label="Atendidos"><input class="num-input" type="number" :value="slide.aerodrome.handled" @input="patchNested('aerodrome', { handled: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Horas TWR"><input class="num-input" type="number" step="0.1" :value="slide.aerodrome.twrHours" @input="patchNested('aerodrome', { twrHours: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Horas GND"><input class="num-input" type="number" step="0.1" :value="slide.aerodrome.gndHours" @input="patchNested('aerodrome', { gndHours: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Horas DEL"><input class="num-input" type="number" step="0.1" :value="slide.aerodrome.delHours" @input="patchNested('aerodrome', { delHours: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Descrição"><input class="num-input" :value="slide.aerodrome.name" @input="patchNested('aerodrome', { name: strVal($event) })" /></FluxFormField>
          </div>

          <FluxDivider>Torre #1 fora do Sudeste</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Posição"><input class="num-input mono" :value="slide.outsideSeTower.callsign" @input="patchNested('outsideSeTower', { callsign: strVal($event).toUpperCase() })" /></FluxFormField>
            <FluxFormField label="Cidade"><input class="num-input" :value="slide.outsideSeTower.city" @input="patchNested('outsideSeTower', { city: strVal($event) })" /></FluxFormField>
            <FluxFormField label="Horas"><input class="num-input" type="number" step="0.1" :value="slide.outsideSeTower.hours" @input="patchNested('outsideSeTower', { hours: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Sessões"><input class="num-input" type="number" :value="slide.outsideSeTower.sessions" @input="patchNested('outsideSeTower', { sessions: numVal($event) })" /></FluxFormField>
          </div>
        </template>

        <!-- 08: PRIME TIME HEATMAP -->
        <template v-else-if="slide.kind === 'prime-time'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1"><FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" /></FluxFormField>
            <FluxFormField label="Linha 2 (amarelo)"><FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" /></FluxFormField>
          </div>
          <FluxFormField label="Subtítulo"><FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" /></FluxFormField>
          <div class="form-grid-2">
            <FluxFormField label="Pico de cobertura (%)"><input class="num-input" type="number" step="0.1" :value="slide.peakCoveragePct" @input="numPatch('peakCoveragePct', $event)" /></FluxFormField>
            <FluxFormField label="Cobertura média (%)"><input class="num-input" type="number" step="0.1" :value="slide.avgCoveragePct" @input="numPatch('avgCoveragePct', $event)" /></FluxFormField>
            <FluxFormField label="% Centro"><input class="num-input" type="number" step="0.1" :value="slide.centerPct" @input="numPatch('centerPct', $event)" /></FluxFormField>
            <FluxFormField label="% TMA"><input class="num-input" type="number" step="0.1" :value="slide.tmaPct" @input="numPatch('tmaPct', $event)" /></FluxFormField>
            <FluxFormField label="% Local"><input class="num-input" type="number" step="0.1" :value="slide.localPct" @input="numPatch('localPct', $event)" /></FluxFormField>
            <FluxFormField label="Legenda do pico"><input class="num-input" :value="slide.peakWindowText" @input="patch({ peakWindowText: strVal($event) })" /></FluxFormField>
          </div>
          <FluxDivider>Mapa de Calor Semanal (horas médias / hora UTC)</FluxDivider>
          <div class="heatmap-editor">
            <div class="heatmap-editor-head">
              <span></span>
              <span v-for="h in slide.hoursUtc" :key="h" class="mono">{{ h }}</span>
            </div>
            <div v-for="(row, rIdx) in slide.days" :key="row.day" class="heatmap-editor-row">
              <span class="mono heatmap-day">{{ row.day }}</span>
              <input
                v-for="(val, cIdx) in row.values"
                :key="cIdx"
                class="heat-input mono"
                type="number"
                step="0.1"
                min="0"
                :value="val"
                @input="updateHeatCell(rIdx, cIdx, numVal($event))"
              />
            </div>
          </div>
        </template>

        <!-- 09: TEAM -->
        <template v-else-if="slide.kind === 'team'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1"><FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" /></FluxFormField>
            <FluxFormField label="Linha 2 (amarelo)"><FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" /></FluxFormField>
          </div>
          <FluxFormField label="Subtítulo"><FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" /></FluxFormField>
          <FluxDivider>Matriz de Novos Controladores</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Controladores ativos"><input class="num-input" type="number" :value="slide.totalControllers" @input="numPatch('totalControllers', $event)" /></FluxFormField>
            <FluxFormField label="Novos controladores"><input class="num-input" type="number" min="1" max="63" :value="slide.newControllers" @input="numPatch('newControllers', $event)" /></FluxFormField>
          </div>
          <FluxFormField label="Quantos vieram da pilotagem (bolinhas amarelas)">
            <input class="num-input" type="number" min="0" :max="slide.newControllers" :value="slide.fromPilotsCount" @input="numPatch('fromPilotsCount', $event)" />
          </FluxFormField>
          <FluxDivider>Distribuição de Horas na Equipe (%)</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(item, idx) in slide.concentration" :key="idx" class="row-grid-corridor">
              <input class="mini-input" :value="item.leadBold + item.leadRest" @input="updateConcentrationLabel(idx, strVal($event))" />
              <input class="mini-input mono" type="number" min="0" max="100" :value="item.pct" @input="updateList('concentration', idx, { pct: numVal($event) })" />
            </div>
          </div>
          <FluxFormField label="Chamada final (Instagram)">
            <FluxFormTextArea :model-value="slide.ctaText" :rows="2" @update:model-value="(v) => patch({ ctaText: String(v ?? '') })" />
          </FluxFormField>
        </template>

        <!-- 10: PEAK RECORDS -->
        <template v-else-if="slide.kind === 'peak-records'">
          <FluxFormField label="Título linha 1"><FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" /></FluxFormField>
          <div class="form-grid-2">
            <FluxFormField label="Linha 2 (amarelo)"><FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" /></FluxFormField>
            <FluxFormField label="Linha 2 (branco)"><FluxFormInput :model-value="slide.titleLine2After" @update:model-value="(v) => patch({ titleLine2After: String(v ?? '') })" /></FluxFormField>
          </div>
          <FluxFormField label="Subtítulo"><FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" /></FluxFormField>
          <FluxDivider>Dias Normais × Dias de Pico</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Qtd. dias de pico"><input class="num-input" type="number" :value="slide.peakDaysCount" @input="numPatch('peakDaysCount', $event)" /></FluxFormField>
            <FluxFormField label="Mov./dia (normal)"><input class="num-input" type="number" :value="slide.normalMovPerDay" @input="numPatch('normalMovPerDay', $event)" /></FluxFormField>
            <FluxFormField label="Mov./dia (pico)"><input class="num-input" type="number" :value="slide.peakMovPerDay" @input="numPatch('peakMovPerDay', $event)" /></FluxFormField>
            <FluxFormField label="ATC h/dia (normal)"><input class="num-input" type="number" step="0.1" :value="slide.normalAtcPerDay" @input="numPatch('normalAtcPerDay', $event)" /></FluxFormField>
            <FluxFormField label="ATC h/dia (pico)"><input class="num-input" type="number" step="0.1" :value="slide.peakAtcPerDay" @input="numPatch('peakAtcPerDay', $event)" /></FluxFormField>
          </div>
          <FluxDivider>Recordes Diários</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Recorde movimentos"><input class="num-input" type="number" :value="slide.movRecord.value" @input="patchNested('movRecord', { value: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Data recorde mov."><input class="num-input" :value="slide.movRecord.dateLabel" @input="patchNested('movRecord', { dateLabel: strVal($event) })" /></FluxFormField>
            <FluxFormField label="Recorde horas ATC"><input class="num-input" type="number" step="0.1" :value="slide.atcRecord.hours" @input="patchNested('atcRecord', { hours: numVal($event) })" /></FluxFormField>
            <FluxFormField label="Data recorde ATC"><input class="num-input" :value="slide.atcRecord.dateLabel" @input="patchNested('atcRecord', { dateLabel: strVal($event) })" /></FluxFormField>
          </div>
          <FluxDivider>Top 8 Aeroportos nos Dias de Pico</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(a, idx) in slide.eventAirports" :key="idx" class="row-grid-partner">
              <input class="mini-input mono" maxlength="4" :value="a.icao" @input="updateList('eventAirports', idx, { icao: strVal($event).toUpperCase() })" />
              <input class="mini-input" :value="a.city" @input="updateList('eventAirports', idx, { city: strVal($event) })" />
              <input class="mini-input mono" type="number" :value="a.movements" @input="updateList('eventAirports', idx, { movements: numVal($event) })" />
              <FluxSecondaryButton icon-leading="trash" size="small" @click="removeFromList('eventAirports', idx)" />
            </div>
          </div>
          <FluxSecondaryButton
            v-if="slide.eventAirports.length < 8"
            icon-leading="plus"
            label="Adicionar aeroporto"
            size="small"
            @click="appendToList('eventAirports', { icao: 'SBSV', city: 'Salvador', movements: 590 })"
          />
        </template>

        <!-- 11: TRAINING -->
        <template v-else-if="slide.kind === 'training'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1">
              <FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Linha 2 (amarelo)">
              <FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Período e Fonte Próprios</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Período (rodapé)">
              <input class="num-input mono" :value="slide.periodOverride ?? ''" @input="patch({ periodOverride: strVal($event) })" />
            </FluxFormField>
            <FluxFormField label="Fonte (rodapé)">
              <input class="num-input" :value="slide.sourceOverride ?? ''" @input="patch({ sourceOverride: strVal($event) })" />
            </FluxFormField>
          </div>
          <FluxDivider>Resumo do Departamento</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Treinamentos">
              <input class="num-input" type="number" min="0" :value="slide.trainingsTotal" @input="numPatch('trainingsTotal', $event)" />
            </FluxFormField>
            <FluxFormField label="Alunos treinados">
              <input class="num-input" type="number" min="0" :value="slide.studentsTrained" @input="numPatch('studentsTrained', $event)" />
            </FluxFormField>
            <FluxFormField label="Exames práticos">
              <input class="num-input" type="number" min="0" :value="slide.examsTotal" @input="numPatch('examsTotal', $event)" />
            </FluxFormField>
            <FluxFormField label="Taxa de aprovação (%)">
              <input class="num-input" type="number" min="0" max="100" :value="slide.approvalRatePct" @input="numPatch('approvalRatePct', $event)" />
            </FluxFormField>
            <FluxFormField label="Exames aprovados">
              <input class="num-input" type="number" min="0" :value="slide.examsApproved" @input="numPatch('examsApproved', $event)" />
            </FluxFormField>
            <FluxFormField label="Exames reprovados">
              <input class="num-input" type="number" min="0" :value="slide.examsFailed" @input="numPatch('examsFailed', $event)" />
            </FluxFormField>
            <FluxFormField label="Total de promoções">
              <input class="num-input" type="number" min="0" :value="slide.promotionsTotal" @input="numPatch('promotionsTotal', $event)" />
            </FluxFormField>
            <FluxFormField label="Sweatbox (%)">
              <input class="num-input" type="number" min="0" max="100" :value="slide.sweatboxPct" @input="numPatch('sweatboxPct', $event)" />
            </FluxFormField>
            <FluxFormField label="Instrutores ativos">
              <input class="num-input" type="number" min="0" :value="slide.activeInstructors" @input="numPatch('activeInstructors', $event)" />
            </FluxFormField>
            <FluxFormField label="Examinadores ativos">
              <input class="num-input" type="number" min="0" :value="slide.activeExaminers" @input="numPatch('activeExaminers', $event)" />
            </FluxFormField>
          </div>
          <FluxDivider>Distribuição por Rating (S1 ao C1)</FluxDivider>
          <div class="bars-editor-list">
            <div class="row-grid-training-rating rating-head">
              <span>Rating</span>
              <span>Treinos</span>
              <span>Exames</span>
              <span>Promoções</span>
            </div>
            <div class="row-grid-training-rating">
              <span class="mono heatmap-day">S1</span>
              <input class="mini-input mono" type="number" min="0" :value="slide.trainingsByRating.S1" @input="patchNested('trainingsByRating', { S1: numVal($event) })" />
              <span class="mono rating-na">teórico</span>
              <input class="mini-input mono" type="number" min="0" :value="slide.promotionsByRating.S1" @input="patchNested('promotionsByRating', { S1: numVal($event) })" />
            </div>
            <div class="row-grid-training-rating">
              <span class="mono heatmap-day">S2</span>
              <input class="mini-input mono" type="number" min="0" :value="slide.trainingsByRating.S2" @input="patchNested('trainingsByRating', { S2: numVal($event) })" />
              <input class="mini-input mono" type="number" min="0" :value="slide.examsByRating.S2" @input="patchNested('examsByRating', { S2: numVal($event) })" />
              <input class="mini-input mono" type="number" min="0" :value="slide.promotionsByRating.S2" @input="patchNested('promotionsByRating', { S2: numVal($event) })" />
            </div>
            <div class="row-grid-training-rating">
              <span class="mono heatmap-day">S3</span>
              <input class="mini-input mono" type="number" min="0" :value="slide.trainingsByRating.S3" @input="patchNested('trainingsByRating', { S3: numVal($event) })" />
              <input class="mini-input mono" type="number" min="0" :value="slide.examsByRating.S3" @input="patchNested('examsByRating', { S3: numVal($event) })" />
              <input class="mini-input mono" type="number" min="0" :value="slide.promotionsByRating.S3" @input="patchNested('promotionsByRating', { S3: numVal($event) })" />
            </div>
            <div class="row-grid-training-rating">
              <span class="mono heatmap-day">C1</span>
              <input class="mini-input mono" type="number" min="0" :value="slide.trainingsByRating.C1" @input="patchNested('trainingsByRating', { C1: numVal($event) })" />
              <input class="mini-input mono" type="number" min="0" :value="slide.examsByRating.C1" @input="patchNested('examsByRating', { C1: numVal($event) })" />
              <input class="mini-input mono" type="number" min="0" :value="slide.promotionsByRating.C1" @input="patchNested('promotionsByRating', { C1: numVal($event) })" />
            </div>
          </div>
        </template>

        <!-- 13: CLOSING -->
        <template v-else-if="slide.kind === 'closing'">
          <div class="form-grid-2">
            <FluxFormField label="Título linha 1 (branco)">
              <FluxFormInput :model-value="slide.titleLine1" @update:model-value="(v) => patch({ titleLine1: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Linha 2 (amarelo)">
              <FluxFormInput :model-value="slide.titleAccent" @update:model-value="(v) => patch({ titleAccent: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Subtítulo">
            <FluxFormTextArea :model-value="slide.subtitle" :rows="2" @update:model-value="(v) => patch({ subtitle: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Agradecimento à Comunidade</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Etiqueta (amarelo)">
              <FluxFormInput :model-value="slide.communityKicker" @update:model-value="(v) => patch({ communityKicker: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Título">
              <FluxFormInput :model-value="slide.communityTitle" @update:model-value="(v) => patch({ communityTitle: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Mensagem para a comunidade">
            <FluxFormTextArea :model-value="slide.communityBody" :rows="3" @update:model-value="(v) => patch({ communityBody: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>Agradecimento à Equipe da Staff</FluxDivider>
          <div class="form-grid-2">
            <FluxFormField label="Etiqueta (verde)">
              <FluxFormInput :model-value="slide.staffKicker" @update:model-value="(v) => patch({ staffKicker: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Título">
              <FluxFormInput :model-value="slide.staffTitle" @update:model-value="(v) => patch({ staffTitle: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Mensagem para a Staff">
            <FluxFormTextArea :model-value="slide.staffBody" :rows="3" @update:model-value="(v) => patch({ staffBody: String(v ?? '') })" />
          </FluxFormField>
          <FluxFormField label="Departamentos destacados">
            <FluxFormInput :model-value="slide.departmentsLine" @update:model-value="(v) => patch({ departmentsLine: String(v ?? '') })" />
          </FluxFormField>
          <FluxDivider>3 Números de Gratidão</FluxDivider>
          <div class="bars-editor-list">
            <div v-for="(st, idx) in slide.stats" :key="idx" class="row-grid-corridor">
              <input class="mini-input" :value="st.label" placeholder="Legenda" @input="updateList('stats', idx, { label: strVal($event) })" />
              <input class="mini-input mono" :value="st.value" placeholder="Valor" @input="updateList('stats', idx, { value: strVal($event) })" />
            </div>
          </div>
          <FluxDivider>Assinatura Final</FluxDivider>
          <FluxFormField label="Etiqueta final (ciano)">
            <FluxFormInput :model-value="slide.signoffKicker" @update:model-value="(v) => patch({ signoffKicker: String(v ?? '') })" />
          </FluxFormField>
          <div class="form-grid-2">
            <FluxFormField label="Frase final (branco)">
              <FluxFormInput :model-value="slide.signoffBefore" @update:model-value="(v) => patch({ signoffBefore: String(v ?? '') })" />
            </FluxFormField>
            <FluxFormField label="Destaque final (amarelo)">
              <FluxFormInput :model-value="slide.signoffAccent" @update:model-value="(v) => patch({ signoffAccent: String(v ?? '') })" />
            </FluxFormField>
          </div>
          <FluxFormField label="Rodapé personalizado">
            <FluxFormInput :model-value="slide.footerOverride ?? ''" @update:model-value="(v) => patch({ footerOverride: String(v ?? '') })" />
          </FluxFormField>
        </template>
      </div>
    </FluxPaneBody>

    <FluxPaneFooter>
      <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 8px;">
        <FluxSecondaryButton
          icon-leading="rotate-left"
          label="Restaurar este card"
          size="small"
          @click="$emit('reset-slide', slide.id)"
        />
        <FluxPrimaryButton
          icon-leading="download"
          label="Baixar PNG"
          size="small"
          @click="$emit('download-slide', slide)"
        />
      </div>
    </FluxPaneFooter>
  </FluxPane>
</template>

<script lang="ts" setup>
import {
  FluxBadge,
  FluxDivider,
  FluxFormField,
  FluxFormInput,
  FluxFormTextArea,
  FluxPane,
  FluxPaneBody,
  FluxPaneFooter,
  FluxPaneHeader,
  FluxPrimaryButton,
  FluxSecondaryButton,
} from '@flux-ui/components';
import type { AtcPositionType, InfographicSlide, PrimeTimeSlide, TeamSlide } from '@shared/types';

const props = defineProps<{
  slide: InfographicSlide;
}>();

const emit = defineEmits<{
  update: [slide: InfographicSlide];
  'download-slide': [slide: InfographicSlide];
  'reset-slide': [id: string];
}>();

function strVal(e: Event): string {
  return (e.target as HTMLInputElement | HTMLSelectElement).value;
}

function numVal(e: Event): number {
  const n = Number((e.target as HTMLInputElement).value);
  return Number.isFinite(n) ? n : 0;
}

const DAY_LABELS: Record<number, string> = {
  1: 'Panorama & Aeroportos',
  2: 'Malha Aérea & Rotas',
  3: 'Pilotos & Frota',
  4: 'Controle ATC & Recordes',
  5: 'Equipe, Treinamento & Fim',
};

function onScheduleDayChange(e: Event): void {
  const day = Number((e.target as HTMLSelectElement).value) || 1;
  patch({ scheduleDay: day, scheduleLabel: DAY_LABELS[day] ?? `Dia ${day}` });
}

function patch(partial: Record<string, unknown>): void {
  emit('update', { ...props.slide, ...partial } as InfographicSlide);
}

function numPatch(key: string, e: Event): void {
  patch({ [key]: numVal(e) });
}

function patchNested(key: string, partial: Record<string, unknown>): void {
  const current = (props.slide as unknown as Record<string, Record<string, unknown>>)[key];
  patch({ [key]: { ...current, ...partial } });
}

function updateList(key: string, idx: number, partial: Record<string, unknown>): void {
  const list = [...((props.slide as unknown as Record<string, Record<string, unknown>[]>)[key] ?? [])];
  list[idx] = { ...list[idx], ...partial };
  patch({ [key]: list });
}

function removeFromList(key: string, idx: number): void {
  const list = [...((props.slide as unknown as Record<string, unknown[]>)[key] ?? [])];
  list.splice(idx, 1);
  patch({ [key]: list });
}

function appendToList(key: string, item: Record<string, unknown>): void {
  const list = [...((props.slide as unknown as Record<string, unknown[]>)[key] ?? []), item];
  patch({ [key]: list });
}

function updateHeatCell(rowIdx: number, colIdx: number, value: number): void {
  if (props.slide.kind !== 'prime-time') return;
  const s = props.slide as PrimeTimeSlide;
  const days = s.days.map((d, ri) =>
    ri === rowIdx
      ? { ...d, values: d.values.map((v, ci) => (ci === colIdx ? value : v)) }
      : d,
  );
  patch({ days });
}

function updateConcentrationLabel(idx: number, fullText: string): void {
  if (props.slide.kind !== 'team') return;
  const s = props.slide as TeamSlide;
  const parts = fullText.trim().split(/\s+/);
  const leadBold = parts.shift() ?? '';
  const leadRest = parts.length ? ` ${parts.join(' ')}` : '';
  const list = s.concentration.map((c, i) => (i === idx ? { ...c, leadBold, leadRest } : c));
  patch({ concentration: list });
}
</script>
