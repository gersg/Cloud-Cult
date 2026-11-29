import React, { useState } from 'react';
import {
  BRAZILIAN_UFS,
  UF_TO_REGION,
  type EditalOpportunity,
  type HarvestLog,
} from '../shared/types';
import { formatDateBR } from '../utils/matchClient';

interface Props {
  editais: EditalOpportunity[];
  harvestLogs: HarvestLog[];
  lastAutoHarvestAt: string | null;
  isHarvesting: boolean;
  onRunHarvest: () => Promise<void>;
  onScrapeCustomUrl: (payload: {
    url: string;
    sourceName: string;
    uf: string;
    municipio: string;
  }) => Promise<void>;
}

export const EditalRadarView: React.FC<Props> = ({
  editais,
  harvestLogs,
  lastAutoHarvestAt,
  isHarvesting,
  onRunHarvest,
  onScrapeCustomUrl,
}) => {
  const [customUrl, setCustomUrl] = useState('');
  const [customSource, setCustomSource] = useState('');
  const [customUf, setCustomUf] = useState('RN');
  const [customMunicipio, setCustomMunicipio] = useState('');
  const [scrapingUrl, setScrapingUrl] = useState(false);
  const [scrapeMessage, setScrapeMessage] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'API' | 'SCRAPER'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const handleCustomScrape = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim()) return;
    setScrapingUrl(true);
    setScrapeMessage(null);
    try {
      await onScrapeCustomUrl({
        url: customUrl.trim(),
        sourceName: customSource.trim() || 'Portal Cultural Personalizado',
        uf: customUf,
        municipio: customMunicipio.trim(),
      });
      setScrapeMessage('Raspagem HTML concluída e editais atualizados com sucesso.');
      setCustomUrl('');
      setCustomSource('');
      setCustomMunicipio('');
    } catch (err) {
      setScrapeMessage(
        err instanceof Error ? err.message : 'Não foi possível extrair dados desta URL.'
      );
    } finally {
      setScrapingUrl(false);
    }
  };

  const filteredEditais = editais.filter((ed) => {
    const okMethod = sourceFilter === 'ALL' || ed.sourceMethod === sourceFilter;
    const q = searchQuery.toLowerCase().trim();
    const okQuery =
      !q ||
      ed.titulo.toLowerCase().includes(q) ||
      ed.orgao.toLowerCase().includes(q) ||
      ed.uf.toLowerCase().includes(q) ||
      ed.municipio.toLowerCase().includes(q) ||
      ed.categories.join(' ').toLowerCase().includes(q);
    return okMethod && okQuery;
  });

  const apiCount = editais.filter((e) => e.sourceMethod === 'API').length;
  const scraperCount = editais.filter((e) => e.sourceMethod === 'SCRAPER').length;

  return (
    <div className="space-y-6">
      {/* Painel Principal de Busca em Tempo Real */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              Fontes Oficiais Conectadas · APIs REST Públicas + Web Scraping HTML (Cheerio)
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Radar de Editais em Tempo Real
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Consulta simultaneamente Mapas Culturais (MinC e Secretarias Estaduais/Municipais), Diários Oficiais via Querido Diário, PNCP e raspagem HTML de portais culturais (MinC, Funarte, Secult, Prosas).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {lastAutoHarvestAt && (
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Última coleta: {new Date(lastAutoHarvestAt).toLocaleString('pt-BR')}
              </div>
            )}
            <button
              type="button"
              onClick={onRunHarvest}
              disabled={isHarvesting}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isHarvesting
                ? 'Coletando APIs & Portais...'
                : 'Executar Coleta em Tempo Real'}
            </button>
          </div>
        </div>

        {/* Métricas objetivas sem pill bloat */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-5 border-t border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Total de Editais Coletados</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {editais.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Via APIs Públicas (Mapas, Querido Diário, PNCP)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-0.5">
              {apiCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Via Web Scraping HTML (Gov.br, Funarte, Secretarias)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {scraperCount}
            </div>
          </div>
        </div>
      </div>

      {/* Raspador Sob Demanda de Portais Regionais */}
      <form
        onSubmit={handleCustomScrape}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Raspagem Direta de Portal Cultural (Web Scraping HTML Sob Demanda)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Informe a URL pública de qualquer secretaria de cultura, fundação estadual ou prefeitura para extrair chamadas e editais em tempo real.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL do Portal Público (https://...)
            </label>
            <input
              type="url"
              required
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://www.gov.br/cultura/pt-br/assuntos/editais"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Órgão / Portal
            </label>
            <input
              type="text"
              value={customSource}
              onChange={(e) => setCustomSource(e.target.value)}
              placeholder="Ex.: Secult Estadual"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              UF ({UF_TO_REGION[customUf]})
            </label>
            <select
              value={customUf}
              onChange={(e) => setCustomUf(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {BRAZILIAN_UFS.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={scrapingUrl}
              className="w-full px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {scrapingUrl ? 'Raspando...' : 'Extrair Agora'}
            </button>
          </div>
        </div>

        {scrapeMessage && (
          <div className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            {scrapeMessage}
          </div>
        )}
      </form>

      {/* Tabela de Logs Reais de Execução das APIs e Scrapers */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Registro das Fontes Consultadas (APIs & Scrapers)
            </h3>
            <p className="text-xs text-slate-500">
              Resultados reais da última execução por endpoint público.
            </p>
          </div>
        </div>

        {harvestLogs.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            Nenhuma execução registrada ainda. Clique em "Executar Coleta em Tempo Real" acima.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Fonte Oficial</th>
                  <th className="py-2.5 px-4 font-semibold">Método</th>
                  <th className="py-2.5 px-4 font-semibold">Situação</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Extraídos</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Novos</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Tempo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {harvestLogs.slice(0, 14).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {log.sourceName}
                      {log.error && (
                        <div className="text-[11px] text-red-600 mt-0.5">{log.error}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{log.method}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`font-semibold ${
                          log.status === 'ok' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {log.status === 'ok' ? 'Conectado' : 'Indisponível'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {log.itemsFound}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-blue-700 font-semibold">
                      +{log.newItemsAdded}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {log.durationMs}ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Catálogo Bruto de Editais Coletados */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900">
            Base de Editais Coletados ({filteredEditais.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar por título, UF, órgão..."
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['ALL', 'API', 'SCRAPER'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSourceFilter(m)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    sourceFilter === m
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m === 'ALL' ? 'Todos' : m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredEditais.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            {isHarvesting
              ? 'Buscando editais reais nas APIs públicas e portais culturais...'
              : 'Nenhum edital encontrado para este filtro.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredEditais.slice(0, 40).map((ed) => (
              <div key={ed.id} className="py-4 flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-700">{ed.sourceMethod}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ed.sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {ed.municipio ? `${ed.municipio}/${ed.uf}` : ed.uf} ({ed.regiao})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatDateBR(ed.publishedAt)}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{ed.titulo}</div>
                  <p className="text-xs text-slate-600 line-clamp-2">{ed.resumo}</p>
                  <div className="text-xs text-slate-500">
                    Categorias: <span className="text-slate-700 font-medium">{ed.categories.join(', ')}</span>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  {ed.url.startsWith('http') && (
                    <a
                      href={ed.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg whitespace-nowrap"
                    >
                      Abrir Fonte Oficial
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
