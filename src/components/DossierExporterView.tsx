import React, { useState } from 'react';
import type {
  BudgetItem,
  CulturalEntity,
  DossierProject,
  EditalOpportunity,
} from '../shared/types';
import {
  exportDossierZip,
  generateAllDossierFiles,
} from '../utils/dossierBuilder';
import { formatBRL } from '../utils/matchClient';

interface Props {
  entity: CulturalEntity;
  edital: EditalOpportunity | null;
  project: DossierProject;
  budget: BudgetItem[];
  uploadedFilesMemory: Record<string, File>;
  onChangeDossier: (nextProject: DossierProject, nextBudget: BudgetItem[]) => void;
  onGoToMatch: () => void;
}

type ExporterTab = 'projeto' | 'planilha' | 'anexos';

export const DossierExporterView: React.FC<Props> = ({
  entity,
  edital,
  project,
  budget,
  uploadedFilesMemory,
  onChangeDossier,
  onGoToMatch,
}) => {
  const [activeTab, setActiveTab] = useState<ExporterTab>('projeto');
  const [activeDocKey, setActiveDocKey] = useState<string>(
    '01_Formulario_Inscricao_e_Plano_Trabalho.md'
  );
  const [zipStatus, setZipStatus] = useState<string | null>(null);

  if (!edital) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
        <h3 className="text-base font-bold text-slate-900">
          Nenhum edital selecionado para enquadramento
        </h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Acesse o painel de Match & Oportunidades e clique em "Enquadrar no Dossiê" em qualquer edital compatível.
        </p>
        <button
          type="button"
          onClick={onGoToMatch}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
        >
          Escolher Edital no Match
        </button>
      </div>
    );
  }

  const sumSol = budget.reduce((a, b) => a + Number(b.solicitado || 0), 0);
  const sumProp = budget.reduce((a, b) => a + Number(b.proprio || 0), 0);
  const sumTot = sumSol + sumProp;
  const pctContra = sumSol > 0 ? (sumProp / sumSol) * 100 : 0;
  const tetoRef = edital.teto > 0 ? edital.teto : 250000;
  const dentroTeto = sumTot <= tetoRef && sumTot > 0;
  const itensCotacao = budget.filter(
    (b) => Number(b.solicitado) + Number(b.proprio) >= 500 && !b.tipoExcecao
  ).length;

  const generatedDocs = generateAllDossierFiles(entity, edital, project, budget);
  const currentDoc =
    generatedDocs.find((d) => d.key === activeDocKey) || generatedDocs[0];

  const handleDownloadZip = async () => {
    setZipStatus('Gerando pacote .ZIP...');
    try {
      const fileName = await exportDossierZip(
        entity,
        edital,
        project,
        budget,
        uploadedFilesMemory
      );
      setZipStatus(`Pacote "${fileName}" baixado com todos os anexos e documentos SICAF.`);
    } catch {
      setZipStatus('Erro ao gerar o arquivo .ZIP.');
    }
  };

  const handleDownloadCsv = () => {
    const planDoc = generatedDocs.find((d) => d.csvContent);
    if (!planDoc?.csvContent) return;
    const blob = new Blob([planDoc.csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '02_Planilha_Fisico_Financeira.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadMd = () => {
    const blob = new Blob([currentDoc.content], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentDoc.key;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho do Edital Enquadrado */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              Enquadramento & Prestação de Contas · {edital.orgao}
            </div>
            <h2 className="text-xl font-bold text-slate-900">{edital.titulo}</h2>
            <div className="text-xs text-slate-600">
              Proponente: <strong>{entity.razao}</strong> ({entity.cnpj || entity.municipio}) · Prazo: {edital.prazo}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onGoToMatch}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              Trocar Edital
            </button>
            <button
              type="button"
              onClick={handleDownloadZip}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              Baixar Dossiê Completo (.ZIP)
            </button>
          </div>
        </div>

        {zipStatus && (
          <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2">
            {zipStatus}
          </div>
        )}

        {/* Resumo Orçamentário & Validação Legal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Orçamento Global</div>
            <div
              className={`text-lg font-bold font-mono tabular-nums ${
                dentroTeto ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {formatBRL(sumTot)}
            </div>
            <div className="text-[11px] text-slate-500">
              {dentroTeto ? `Dentro do teto (${formatBRL(tetoRef)})` : `Acima de ${formatBRL(tetoRef)}`}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Contrapartida</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
              {pctContra.toFixed(1)}% ({formatBRL(sumProp)})
            </div>
            <div className="text-[11px] text-slate-500">
              Mínimo do edital: {edital.contrapartidaMinPct}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Acessibilidade</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">
              Libras & Audiodescrição
            </div>
            <div className="text-[11px] text-slate-500">Prevista no plano e orçamento</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Regra CGM Item 13.1</div>
            <div className="text-lg font-bold font-mono tabular-nums text-amber-700">
              {itensCotacao} rubrica(s) ≥ R$ 500
            </div>
            <div className="text-[11px] text-slate-500">Exigem 3 cotações de mercado</div>
          </div>
        </div>

        {/* Sub-abas */}
        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              ['projeto', '1. Dados do Projeto'],
              ['planilha', '2. Planilha Físico-Financeira'],
              ['anexos', '3. Formulários & Anexos (A–Q)'],
            ] as Array<[ExporterTab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ABA 1: PROJETO */}
      {activeTab === 'projeto' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Título do Projeto Cultural
            </label>
            <input
              type="text"
              value={project.titulo}
              onChange={(e) =>
                onChangeDossier({ ...project, titulo: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Período de Execução
            </label>
            <input
              type="text"
              value={project.periodo}
              onChange={(e) =>
                onChangeDossier({ ...project, periodo: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Local de Realização
            </label>
            <input
              type="text"
              value={project.local}
              onChange={(e) =>
                onChangeDossier({ ...project, local: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Protocolo / Processo
            </label>
            <input
              type="text"
              value={project.processo}
              onChange={(e) =>
                onChangeDossier({ ...project, processo: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Público Estimado
            </label>
            <input
              type="text"
              value={project.publico}
              onChange={(e) =>
                onChangeDossier({ ...project, publico: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Objeto e Justificativa
            </label>
            <textarea
              rows={3}
              value={project.justificativa}
              onChange={(e) =>
                onChangeDossier({ ...project, justificativa: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Metas Quantificáveis
            </label>
            <textarea
              rows={3}
              value={project.metas}
              onChange={(e) =>
                onChangeDossier({ ...project, metas: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Plano de Acessibilidade
            </label>
            <textarea
              rows={2}
              value={project.acessibilidade}
              onChange={(e) =>
                onChangeDossier({ ...project, acessibilidade: e.target.value }, budget)
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      )}

      {/* ABA 2: PLANILHA FÍSICO-FINANCEIRA */}
      {activeTab === 'planilha' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              Rubricas com valor total igual ou superior a R$ 500,00 recebem indicação automática de 3 cotações (exceto rubricas artísticas dispensadas).
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangeDossier(project, [
                    ...budget,
                    {
                      id: Date.now(),
                      categoria: '2. Produção / Execução',
                      item: 'Nova Rubrica Cultural',
                      solicitado: 3000,
                      proprio: 0,
                      tipoExcecao: false,
                    },
                  ])
                }
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                + Adicionar Rubrica
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                Exportar Planilha (.CSV)
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <th className="p-3 font-semibold">Etapa</th>
                  <th className="p-3 font-semibold">Discriminação</th>
                  <th className="p-3 font-semibold text-right">Solicitado (R$)</th>
                  <th className="p-3 font-semibold text-right">Próprio (R$)</th>
                  <th className="p-3 font-semibold text-right">Total (R$)</th>
                  <th className="p-3 font-semibold text-center">Cotações</th>
                  <th className="p-3 font-semibold text-center">Remover</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {budget.map((row, idx) => {
                  const tot = Number(row.solicitado) + Number(row.proprio);
                  const needsQuotes = tot >= 500 && !row.tipoExcecao;
                  return (
                    <tr key={row.id}>
                      <td className="p-2.5">
                        <input
                          type="text"
                          value={row.categoria}
                          onChange={(e) => {
                            const next = [...budget];
                            next[idx] = { ...next[idx], categoria: e.target.value };
                            onChangeDossier(project, next);
                          }}
                          className="w-full px-2 py-1 text-xs font-medium border border-transparent hover:border-slate-200 rounded"
                        />
                      </td>
                      <td className="p-2.5">
                        <input
                          type="text"
                          value={row.item}
                          onChange={(e) => {
                            const next = [...budget];
                            next[idx] = { ...next[idx], item: e.target.value };
                            onChangeDossier(project, next);
                          }}
                          className="w-full px-2 py-1 text-xs border border-transparent hover:border-slate-200 rounded"
                        />
                      </td>
                      <td className="p-2.5 text-right">
                        <input
                          type="number"
                          step={100}
                          value={row.solicitado}
                          onChange={(e) => {
                            const next = [...budget];
                            next[idx] = {
                              ...next[idx],
                              solicitado: Number(e.target.value) || 0,
                            };
                            onChangeDossier(project, next);
                          }}
                          className="w-28 text-right px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded"
                        />
                      </td>
                      <td className="p-2.5 text-right">
                        <input
                          type="number"
                          step={100}
                          value={row.proprio}
                          onChange={(e) => {
                            const next = [...budget];
                            next[idx] = {
                              ...next[idx],
                              proprio: Number(e.target.value) || 0,
                            };
                            onChangeDossier(project, next);
                          }}
                          className="w-28 text-right px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded"
                        />
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatBRL(tot)}
                      </td>
                      <td className="p-2.5 text-center text-[11px] font-medium">
                        {row.tipoExcecao ? (
                          <span className="text-blue-700">Dispensado (Artístico)</span>
                        ) : needsQuotes ? (
                          <span className="text-amber-700 font-semibold">3 Cotações</span>
                        ) : (
                          <span className="text-slate-500">Dispensado</span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeDossier(
                              project,
                              budget.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-xs font-semibold text-red-600 hover:text-red-800 px-2 py-1"
                        >
                          Excluir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA 3: ANEXOS GERADOS */}
      {activeTab === 'anexos' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {generatedDocs.map((doc) => (
                <button
                  key={doc.key}
                  type="button"
                  onClick={() => setActiveDocKey(doc.key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                    doc.key === currentDoc.key
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {doc.shortLabel}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadMd}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                Baixar (.MD)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                Imprimir / PDF
              </button>
            </div>
          </div>

          <div
            id="print-document-container"
            className="border border-slate-200 rounded-lg p-5 bg-slate-50 space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-200 pb-2">
              <span className="font-mono font-semibold text-slate-800">
                {currentDoc.folder}/{currentDoc.key}
              </span>
              <span>{currentDoc.title}</span>
            </div>
            <pre className="whitespace-pre-wrap font-mono text-xs text-slate-800 leading-relaxed">
              {currentDoc.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
