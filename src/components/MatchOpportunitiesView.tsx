import React, { useMemo, useState } from 'react';
import {
  CULTURAL_CATEGORIES,
  MACRO_REGIONS,
  type CulturalEntity,
  type EditalOpportunity,
} from '../shared/types';
import { computeClientMatch, formatBRL } from '../utils/matchClient';

interface Props {
  entity: CulturalEntity;
  editais: EditalOpportunity[];
  selectedEditalId: string;
  onSelectForDossier: (editalId: string) => void;
  onGoToRadar: () => void;
}

export const MatchOpportunitiesView: React.FC<Props> = ({
  entity,
  editais,
  selectedEditalId,
  onSelectForDossier,
  onGoToRadar,
}) => {
  const [regionFilter, setRegionFilter] = useState<string>('TODAS');
  const [categoryFilter, setCategoryFilter] = useState<string>('TODAS');
  const [minScore, setMinScore] = useState<number>(0);
  const [searchText, setSearchText] = useState<string>('');

  const scoredEditais = useMemo(() => {
    return editais
      .map((edital) => ({
        edital,
        match: computeClientMatch(entity, edital),
      }))
      .filter(({ edital, match }) => {
        const okRegion = regionFilter === 'TODAS' || edital.regiao === regionFilter;
        const okCategory =
          categoryFilter === 'TODAS' ||
          edital.categories.includes(categoryFilter) ||
          match.matchedCategories.includes(categoryFilter);
        const okScore = match.score >= minScore;
        const q = searchText.toLowerCase().trim();
        const okSearch =
          !q ||
          edital.titulo.toLowerCase().includes(q) ||
          edital.orgao.toLowerCase().includes(q) ||
          edital.uf.toLowerCase().includes(q) ||
          edital.municipio.toLowerCase().includes(q);
        return okRegion && okCategory && okScore && okSearch;
      })
      .sort((a, b) => b.match.score - a.match.score);
  }, [editais, entity, regionFilter, categoryFilter, minScore, searchText]);

  const highCount = scoredEditais.filter((s) => s.match.score >= 75).length;

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Filtros */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              Entidade Avaliada: {entity.razao} · {entity.municipio}/{entity.uf} ({entity.regiao})
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Match de Editais por Categoria & Região Geográfica
            </h2>
            <p className="text-sm text-slate-600">
              {highCount} oportunidade(s) com alto grau de compatibilidade (≥ 75%) para{' '}
              <span className="font-semibold text-slate-800">
                {entity.categories.join(', ')}
              </span>.
            </p>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 shrink-0">
            Limiar de Alerta por E-mail: <strong>{entity.minMatchScore}%</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Buscar edital, UF ou órgão..."
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          >
            <option value="TODAS">Região: Todas</option>
            {MACRO_REGIONS.map((reg) => (
              <option key={reg} value={reg}>
                Região {reg}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          >
            <option value="TODAS">Categoria: Todas</option>
            {CULTURAL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 font-semibold"
          >
            <option value={0}>Score: Todos (0–100%)</option>
            <option value={75}>Alto Match (≥ 75%)</option>
            <option value={50}>Match Moderado (≥ 50%)</option>
          </select>
        </div>
      </div>

      {/* Lista de Oportunidades */}
      {editais.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <div className="text-sm font-semibold text-slate-900">
            Nenhum edital coletado ainda.
          </div>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Execute a busca em tempo real no Radar de Editais para consultar as APIs oficiais e extrair oportunidades culturais.
          </p>
          <button
            type="button"
            onClick={onGoToRadar}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
          >
            Ir para Radar de Editais
          </button>
        </div>
      ) : scoredEditais.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Nenhum edital encontrado com os filtros atuais. Experimente ampliar o filtro de região ou score mínimo.
        </div>
      ) : (
        <div className="space-y-4">
          {scoredEditais.slice(0, 50).map(({ edital, match }) => {
            const isSelected = edital.id === selectedEditalId;
            const scoreTextClass =
              match.score >= 75
                ? 'text-emerald-700'
                : match.score >= 50
                  ? 'text-amber-700'
                  : 'text-slate-600';

            return (
              <article
                key={edital.id}
                className={`bg-white border rounded-xl p-6 transition-colors ${
                  isSelected ? 'border-blue-700' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                  <div className="space-y-1.5 min-w-0">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-700">{edital.esfera}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {edital.municipio ? `${edital.municipio}/${edital.uf}` : edital.uf} ({edital.regiao})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{edital.sourceName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{edital.sourceMethod}</span>
                      {isSelected && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-blue-700">Ativo no Dossiê</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{edital.titulo}</h3>
                    <div className="text-xs text-slate-600">
                      {edital.orgao}
                      {edital.prazo && ` · Prazo: ${edital.prazo}`}
                      {edital.teto > 0 && ` · Teto ref.: ${formatBRL(edital.teto)}`}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">
                      {edital.resumo}
                    </p>
                  </div>

                  <div className="flex sm:flex-row lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] font-medium text-slate-500">Compatibilidade</div>
                      <div className={`text-2xl font-bold font-mono tabular-nums ${scoreTextClass}`}>
                        {match.score}%
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {edital.url.startsWith('http') && (
                        <a
                          href={edital.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                        >
                          Edital Oficial
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectForDossier(edital.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Enquadrar no Dossiê
                      </button>
                    </div>
                  </div>
                </div>

                {/* Critérios do Match */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
                  {match.checks.map((chk) => (
                    <div key={chk.label} className="space-y-0.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className={chk.ok ? 'text-emerald-800' : 'text-slate-700'}>
                          {chk.ok ? '✓' : '·'} {chk.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {chk.points}/{chk.maxPoints}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-snug">{chk.detail}</p>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
