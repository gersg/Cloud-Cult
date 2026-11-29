import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BudgetItem,
  CulturalEntity,
  DossierProject,
  DossierState,
  EditalOpportunity,
  EmailNotificationLog,
  HarvestLog,
} from './shared/types';
import { computeClientMatch } from './utils/matchClient';
import {
  createDefaultBudget,
  createDefaultDossierProject,
} from './utils/dossierBuilder';
import { EntityRegistrationView } from './components/EntityRegistrationView';
import { EditalRadarView } from './components/EditalRadarView';
import { MatchOpportunitiesView } from './components/MatchOpportunitiesView';
import { EmailAlertsView } from './components/EmailAlertsView';
import { DossierExporterView } from './components/DossierExporterView';

type ActiveView = 'match' | 'radar' | 'entity' | 'alerts' | 'dossier';

interface BootstrapPayload {
  entities: CulturalEntity[];
  editais: EditalOpportunity[];
  harvestLogs: HarvestLog[];
  notifications: EmailNotificationLog[];
  dossierStates: Record<string, DossierState>;
  lastAutoHarvestAt: string | null;
  isHarvesting: boolean;
  smtpConfigured: boolean;
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [entities, setEntities] = useState<CulturalEntity[]>([]);
  const [activeEntityId, setActiveEntityId] = useState<string>('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [editais, setEditais] = useState<EditalOpportunity[]>([]);
  const [harvestLogs, setHarvestLogs] = useState<HarvestLog[]>([]);
  const [notifications, setNotifications] = useState<EmailNotificationLog[]>([]);
  const [dossierStates, setDossierStates] = useState<Record<string, DossierState>>({});
  const [lastAutoHarvestAt, setLastAutoHarvestAt] = useState<string | null>(null);
  const [isHarvesting, setIsHarvesting] = useState(false);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('match');
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [uploadedFilesMemory, setUploadedFilesMemory] = useState<Record<string, File>>({});

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Falha ao carregar dados da plataforma.');
      const data = (await res.json()) as BootstrapPayload;
      setEntities(data.entities || []);
      setEditais(data.editais || []);
      setHarvestLogs(data.harvestLogs || []);
      setNotifications(data.notifications || []);
      setDossierStates(data.dossierStates || {});
      setLastAutoHarvestAt(data.lastAutoHarvestAt);
      setIsHarvesting(Boolean(data.isHarvesting));
      setSmtpConfigured(Boolean(data.smtpConfigured));

      setActiveEntityId((prev) => {
        if (prev && data.entities.some((e) => e.id === prev)) return prev;
        return data.entities[0]?.id || '';
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro de conexão com o servidor.',
        'err'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  // Se a coleta inicial ainda estiver rodando no boot, atualiza uma vez após 5s
  useEffect(() => {
    if (!loading && editais.length === 0) {
      const timer = setTimeout(() => {
        fetchBootstrap();
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [loading, editais.length, fetchBootstrap]);

  const activeEntity = useMemo(
    () => entities.find((e) => e.id === activeEntityId) || entities[0] || null,
    [entities, activeEntityId]
  );

  const highMatchCount = useMemo(() => {
    if (!activeEntity) return 0;
    return editais.filter((ed) => computeClientMatch(activeEntity, ed).score >= 75).length;
  }, [activeEntity, editais]);

  const handleSaveEntity = async (
    payload: Partial<CulturalEntity>,
    creating: boolean
  ) => {
    const url = creating ? '/api/entities' : `/api/entities/${activeEntity?.id}`;
    const method = creating ? 'POST' : 'PUT';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao salvar entidade cultural.');
    }

    const saved = data.entity as CulturalEntity;
    const notifLog = data.notificationLog as EmailNotificationLog | null;

    setEntities((prev) =>
      creating
        ? [saved, ...prev]
        : prev.map((e) => (e.id === saved.id ? saved : e))
    );
    setActiveEntityId(saved.id);
    setIsCreatingNew(false);
    setActiveView('match');

    if (notifLog) {
      setNotifications((prev) => [notifLog, ...prev]);
      showToast(
        `Entidade salva! Alerta automático enviado para ${notifLog.recipientEmail} (${notifLog.matchedCount} editais compatíveis).`
      );
    } else {
      showToast(
        creating
          ? 'Entidade cultural cadastrada e Match ativado.'
          : 'Cadastro institucional atualizado com sucesso.'
      );
    }
  };

  const handleUpdateAlertSettings = async (
    entityId: string,
    updates: Partial<CulturalEntity>
  ) => {
    const target = entities.find((e) => e.id === entityId);
    if (!target) return;
    const res = await fetch(`/api/entities/${entityId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...target, ...updates }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Erro ao atualizar preferências.', 'err');
      return;
    }
    const saved = data.entity as CulturalEntity;
    setEntities((prev) => prev.map((e) => (e.id === saved.id ? saved : e)));
    if (data.notificationLog) {
      setNotifications((prev) => [data.notificationLog, ...prev]);
    }
    showToast('Preferências de alerta atualizadas.');
  };

  const handleRunHarvest = async () => {
    setIsHarvesting(true);
    try {
      const res = await fetch('/api/editais/harvest', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha na coleta em tempo real.');
      setEditais(data.editais || []);
      setHarvestLogs(data.harvestLogs || []);
      setNotifications(data.notifications || []);
      setLastAutoHarvestAt(new Date().toISOString());

      const sentCount = Array.isArray(data.notificationsSent)
        ? data.notificationsSent.length
        : 0;
      showToast(
        `Coleta concluída: ${data.totalEditais} editais ativos (${data.newCount} novos)${
          sentCount > 0 ? ` · ${sentCount} e-mail(s) de match disparado(s)!` : '.'
        }`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro na coleta.', 'err');
    } finally {
      setIsHarvesting(false);
    }
  };

  const handleScrapeCustomUrl = async (payload: {
    url: string;
    sourceName: string;
    uf: string;
    municipio: string;
  }) => {
    const res = await fetch('/api/editais/scrape-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Falha na raspagem da URL.');
    }
    setEditais(data.editais || []);
    setHarvestLogs(data.harvestLogs || []);
    setNotifications(data.notifications || []);
    showToast(
      `Raspagem concluída: ${data.itemsExtracted} oportunidade(s) extraída(s) de ${payload.sourceName}.`
    );
  };

  const handleSendTestNotification = async (entityId: string) => {
    const res = await fetch('/api/notifications/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entityId }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao enviar e-mail.');
    }
    setNotifications(data.notifications || []);
    showToast(`E-mail enviado para ${data.log.recipientEmail}!`);
    return data.log as EmailNotificationLog;
  };

  const activeDossier: DossierState = useMemo(() => {
    if (!activeEntity) {
      return {
        selectedEditalId: '',
        project: {
          titulo: '',
          periodo: '',
          local: '',
          processo: '',
          publico: '',
          justificativa: '',
          metas: '',
          acessibilidade: '',
        },
        budget: createDefaultBudget(),
      };
    }
    const stored = dossierStates[activeEntity.id];
    if (stored) return stored;
    return {
      selectedEditalId: editais[0]?.id || '',
      project: createDefaultDossierProject(activeEntity),
      budget: createDefaultBudget(),
    };
  }, [activeEntity, dossierStates, editais]);

  const updateDossier = async (
    nextEditalId: string,
    nextProject: DossierProject,
    nextBudget: BudgetItem[]
  ) => {
    if (!activeEntity) return;
    const nextState: DossierState = {
      selectedEditalId: nextEditalId,
      project: nextProject,
      budget: nextBudget,
    };
    setDossierStates((prev) => ({ ...prev, [activeEntity.id]: nextState }));
    await fetch(`/api/dossier/${activeEntity.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextState),
    }).catch(() => {});
  };

  const handleSelectEditalForDossier = (editalId: string) => {
    updateDossier(editalId, activeDossier.project, activeDossier.budget);
    setActiveView('dossier');
    showToast('Edital carregado no Enquadrador e Gerador de Dossiê.');
  };

  const selectedEdital = useMemo(() => {
    if (!editais.length) return null;
    return (
      editais.find((e) => e.id === activeDossier.selectedEditalId) || editais[0]
    );
  }, [editais, activeDossier.selectedEditalId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">
          Carregando plataforma Konnekti...
        </div>
      </div>
    );
  }

  // FLUXO INICIAL: PRIMEIRO CADASTRO DE ENTIDADE CULTURAL
  if (entities.length === 0 || isCreatingNew) {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
          <div className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Konnekti
          </div>
          <div className="hidden md:flex items-center gap-4 text-xs text-slate-500">
            <span>Democratizando o acesso a editais e fomentando a cultura regional</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700 font-semibold">
              {editais.length} editais coletados em tempo real
            </span>
          </div>
          <div className="shrink-0">
            {entities.length > 0 && (
              <button
                type="button"
                onClick={() => setIsCreatingNew(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                Voltar ao Painel
              </button>
            )}
          </div>
        </header>

        <main className="max-w-6xl mx-auto p-6 sm:p-8">
          <EntityRegistrationView
            entity={null}
            isCreatingNew={true}
            onSaveEntity={handleSaveEntity}
            onCancelNew={entities.length > 0 ? () => setIsCreatingNew(false) : undefined}
            uploadedFilesMemory={uploadedFilesMemory}
            onUploadDocFile={(docId, file) =>
              setUploadedFilesMemory((prev) => ({ ...prev, [docId]: file }))
            }
          />
        </main>

        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg border text-xs font-semibold shadow-lg ${
              toast.tone === 'err'
                ? 'bg-red-700 text-white border-red-800'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
    );
  }

  const navItems: Array<{
    id: ActiveView;
    label: string;
    metric?: string;
  }> = [
    {
      id: 'match',
      label: 'Match & Oportunidades',
      metric: String(highMatchCount),
    },
    {
      id: 'radar',
      label: 'Radar de Editais (APIs)',
      metric: String(editais.length),
    },
    {
      id: 'entity',
      label: 'Entidade & Docs SICAF',
    },
    {
      id: 'alerts',
      label: 'Alertas por E-mail',
      metric: String(notifications.length),
    },
    {
      id: 'dossier',
      label: 'Dossiê & Anexos (.ZIP)',
    },
  ];

  const viewTitles: Record<ActiveView, string> = {
    match: 'Match de Editais por Categoria & Região',
    radar: 'Radar em Tempo Real (APIs Públicas & Web Scraping)',
    entity: 'Cadastro Institucional & Documentação SICAF',
    alerts: 'Notificações Automáticas por E-mail',
    dossier: 'Enquadrador Legal & Exportador de Dossiê (.ZIP)',
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      {/* Sidebar fixa */}
      <aside className="w-full lg:w-64 bg-slate-900 text-white flex flex-col justify-between shrink-0 lg:sticky lg:top-0 lg:h-screen border-b lg:border-b-0 lg:border-r border-slate-800">
        <div>
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <span className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              Konnekti
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              Cultura Regional
            </span>
          </div>

          {/* Seletor de Entidade Cadastrada */}
          <div className="p-4 border-b border-slate-800 space-y-2.5">
            <label className="block text-[11px] font-medium text-slate-400">
              Entidade Cultural Ativa
            </label>
            <select
              value={activeEntity?.id || ''}
              onChange={(e) => setActiveEntityId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-semibold bg-slate-800 text-white border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.fantasia || ent.razao} ({ent.uf})
                </option>
              ))}
            </select>
            {activeEntity && (
              <div className="text-[11px] text-slate-400 truncate">
                {activeEntity.municipio}/{activeEntity.uf} · {activeEntity.regiao}
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsCreatingNew(true)}
              className="w-full py-2 px-3 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              + Cadastrar Nova Entidade
            </button>
          </div>

          {/* Navegação */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.metric !== undefined && (
                    <span className="font-mono tabular-nums text-[11px] opacity-80 ml-2">
                      {item.metric}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div>Fontes: Mapas Culturais · Querido Diário · PNCP · Gov.br</div>
          <div>Alertas SMTP ativos em segundo plano</div>
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (3 zonas limpas) */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8 sticky top-0 z-20">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 truncate">
              Konnekti / {viewTitles[activeView]}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleRunHarvest}
              disabled={isHarvesting}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isHarvesting ? 'Buscando Editais...' : 'Buscar Editais Agora'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 sm:p-8 max-w-6xl w-full mx-auto">
          {activeView === 'match' && activeEntity && (
            <MatchOpportunitiesView
              entity={activeEntity}
              editais={editais}
              selectedEditalId={activeDossier.selectedEditalId}
              onSelectForDossier={handleSelectEditalForDossier}
              onGoToRadar={() => setActiveView('radar')}
            />
          )}

          {activeView === 'radar' && (
            <EditalRadarView
              editais={editais}
              harvestLogs={harvestLogs}
              lastAutoHarvestAt={lastAutoHarvestAt}
              isHarvesting={isHarvesting}
              onRunHarvest={handleRunHarvest}
              onScrapeCustomUrl={handleScrapeCustomUrl}
            />
          )}

          {activeView === 'entity' && activeEntity && (
            <EntityRegistrationView
              entity={activeEntity}
              isCreatingNew={false}
              onSaveEntity={handleSaveEntity}
              uploadedFilesMemory={uploadedFilesMemory}
              onUploadDocFile={(docId, file) =>
                setUploadedFilesMemory((prev) => ({ ...prev, [docId]: file }))
              }
            />
          )}

          {activeView === 'alerts' && activeEntity && (
            <EmailAlertsView
              entity={activeEntity}
              notifications={notifications}
              smtpConfigured={smtpConfigured}
              onSendTestNotification={handleSendTestNotification}
              onUpdateAlertSettings={handleUpdateAlertSettings}
            />
          )}

          {activeView === 'dossier' && activeEntity && (
            <DossierExporterView
              entity={activeEntity}
              edital={selectedEdital}
              project={activeDossier.project}
              budget={activeDossier.budget}
              uploadedFilesMemory={uploadedFilesMemory}
              onChangeDossier={(nextProject, nextBudget) =>
                updateDossier(
                  selectedEdital?.id || activeDossier.selectedEditalId,
                  nextProject,
                  nextBudget
                )
              }
              onGoToMatch={() => setActiveView('match')}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg border text-xs font-semibold shadow-lg ${
            toast.tone === 'err'
              ? 'bg-red-700 text-white border-red-800'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
