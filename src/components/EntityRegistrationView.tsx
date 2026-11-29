import React, { useState } from 'react';
import {
  BRAZILIAN_UFS,
  CULTURAL_CATEGORIES,
  ENTITY_NATURE_LABELS,
  UF_TO_REGION,
  type CulturalEntity,
  type EntityNatureType,
  type SicafDoc,
} from '../shared/types';
import { calculateYearsFromDate, formatDateBR } from '../utils/matchClient';

interface Props {
  entity: CulturalEntity | null;
  isCreatingNew: boolean;
  onSaveEntity: (payload: Partial<CulturalEntity>, isNew: boolean) => Promise<void>;
  onCancelNew?: () => void;
  uploadedFilesMemory: Record<string, File>;
  onUploadDocFile: (docId: string, file: File) => void;
}

type SicafTab = 'identificacao' | 'dirigentes' | 'juridica' | 'fiscal';

function createInitialDocs(): {
  docsJuridica: SicafDoc[];
  docsFiscal: SicafDoc[];
} {
  return {
    docsJuridica: [
      { id: 'doc_cnpj', nome: 'Comprovante de Inscrição e Situação Cadastral (Cartão CNPJ)', status: 'Válido', validade: '2027-12-31', codigo: '', fileName: '' },
      { id: 'doc_estatuto', nome: 'Estatuto Social Consolidado e Registrado em Cartório', status: 'Pendente', validade: 'Indeterminado', codigo: '', fileName: '' },
      { id: 'doc_ata', nome: 'Ata de Eleição e Posse da Diretoria Atual em Exercício', status: 'Pendente', validade: '', codigo: '', fileName: '' },
      { id: 'doc_rg_rep', nome: 'Documento Oficial com Foto (RG e CPF) do Representante Legal', status: 'Válido', validade: 'Indeterminado', codigo: '', fileName: '' },
      { id: 'doc_endereco', nome: 'Comprovante de Domicílio Fiscal no Município (Conta / IPTU)', status: 'Pendente', validade: '', codigo: '', fileName: '' },
      { id: 'doc_portfolio', nome: 'Portfólio Cultural e Comprovante no Mapa Cultural', status: 'Pendente', validade: '', codigo: '', fileName: '' },
    ],
    docsFiscal: [
      { id: 'cnd_federal', nome: 'Certidão Negativa de Débitos Federais e Dívida Ativa (PGFN/RFB)', status: 'Pendente', validade: '', codigo: '', fileName: '' },
      { id: 'cnd_estadual', nome: 'Certidão Negativa de Débitos Estaduais (SEFAZ / PGE)', status: 'Pendente', validade: '', codigo: '', fileName: '' },
      { id: 'cnd_municipal', nome: 'Certidão Negativa de Débitos Municipais (SEMUT / Fazenda)', status: 'Pendente', validade: '', codigo: '', fileName: '' },
      { id: 'cnd_fgts', nome: 'Certificado de Regularidade do FGTS (CRF / Caixa)', status: 'Pendente', validade: '', codigo: '', fileName: '' },
      { id: 'cnd_trabalhista', nome: 'Certidão Negativa de Débitos Trabalhistas (CNDT / TST)', status: 'Pendente', validade: '', codigo: '', fileName: '' },
    ],
  };
}

function createBlankDraft(): Partial<CulturalEntity> {
  const docs = createInitialDocs();
  return {
    razao: '',
    fantasia: '',
    cnpj: '',
    fundacao: '2020-01-15',
    natureza: 'OSC_ASSOCIACAO',
    cnae: '94.93-6-00 - Atividades de organizações associativas ligadas à cultura e à arte',
    cim: '',
    endereco: '',
    municipio: '',
    uf: 'RN',
    regiao: 'Nordeste',
    categories: ['Culturas Populares & Tradicionais', 'Formação & Educação Cultural'],
    mapaCultural: '',
    transferegov: '',
    banco: '',
    repNome: '',
    repCpf: '',
    repRg: '',
    repCargo: 'Diretor(a) Presidente',
    repMandatoInicio: '2025-01-01',
    repMandatoFim: '2028-01-01',
    repTelefone: '',
    repEmail: '',
    portfolio: '',
    naoImpedimento: true,
    notificationsEnabled: true,
    minMatchScore: 70,
    docsJuridica: docs.docsJuridica,
    docsFiscal: docs.docsFiscal,
  };
}

export const EntityRegistrationView: React.FC<Props> = ({
  entity,
  isCreatingNew,
  onSaveEntity,
  onCancelNew,
  uploadedFilesMemory,
  onUploadDocFile,
}) => {
  const [activeTab, setActiveTab] = useState<SicafTab>('identificacao');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<CulturalEntity>>(() =>
    isCreatingNew || !entity ? createBlankDraft() : { ...entity }
  );

  // Sync when switching selected entity
  React.useEffect(() => {
    if (isCreatingNew || !entity) {
      setDraft(createBlankDraft());
    } else {
      setDraft({ ...entity });
    }
    setFormError(null);
  }, [entity?.id, isCreatingNew]);

  const uf = (draft.uf || 'RN').toUpperCase();
  const regiao = UF_TO_REGION[uf] || 'Nordeste';
  const anos = calculateYearsFromDate(draft.fundacao || '');

  const allDocs = [...(draft.docsJuridica || []), ...(draft.docsFiscal || [])];
  const validDocsCount = allDocs.filter((d) => d.status === 'Válido').length;
  const sicafPct = allDocs.length > 0 ? Math.round((validDocsCount / allDocs.length) * 100) : 0;

  const toggleCategory = (cat: string) => {
    const current = draft.categories || [];
    const exists = current.includes(cat);
    const next = exists ? current.filter((c) => c !== cat) : [...current, cat];
    setDraft({ ...draft, categories: next });
  };

  const applyRegionalPreset = () => {
    const docs = createInitialDocs();
    docs.docsJuridica = docs.docsJuridica.map((d, i) =>
      i < 5 ? { ...d, status: 'Válido', validade: '2027-06-30', codigo: `REG-RN-0${i + 1}` } : d
    );
    docs.docsFiscal = docs.docsFiscal.map((d, i) =>
      i !== 3 ? { ...d, status: 'Válido', validade: '2027-04-15', codigo: `CND-2026-0${i + 1}` } : d
    );

    setDraft({
      ...draft,
      razao: 'Instituto Criativo Potiguar de Cultura e Memória',
      fantasia: 'Instituto Criativo Potiguar',
      cnpj: '12.345.678/0001-90',
      fundacao: '2019-05-14',
      natureza: 'OSC_ASSOCIACAO',
      cnae: '94.93-6-00 - Atividades de organizações associativas ligadas à cultura e à arte',
      cim: '184.920-4',
      endereco: 'Rua Dr. Manoel Augusto Bezerra de Araújo, 240, Ponta Negra - CEP 59090-430',
      municipio: 'Natal',
      uf: 'RN',
      regiao: 'Nordeste',
      categories: [
        'Literatura & Livro',
        'Culturas Populares & Tradicionais',
        'Formação & Educação Cultural',
        'Música',
      ],
      mapaCultural: 'Agente #4812 (Ativo)',
      transferegov: 'Proponente Habilitado #882910',
      banco: 'Banco do Brasil · Ag. 3525-4 · CC 44.120-9',
      repNome: 'Ana Carolina da Silva',
      repCpf: '123.456.789-00',
      repRg: '2.456.789 SSP/RN',
      repCargo: 'Diretora Presidente',
      repMandatoInicio: '2025-01-15',
      repMandatoFim: '2028-01-14',
      repTelefone: '(84) 99988-7766',
      repEmail: 'diretoria@institutopotiguar.org.br',
      portfolio:
        'Organização cultural sem fins lucrativos sediada em Natal/RN com atuação em festivais literários, oficinas de poesia popular, música regional e formação de jovens produtores.',
      naoImpedimento: true,
      notificationsEnabled: true,
      minMatchScore: 65,
      docsJuridica: docs.docsJuridica,
      docsFiscal: docs.docsFiscal,
    });
    setFormError(null);
  };

  const updateDoc = (
    group: 'docsJuridica' | 'docsFiscal',
    idx: number,
    field: keyof SicafDoc,
    value: string
  ) => {
    const list = [...(draft[group] || [])];
    list[idx] = { ...list[idx], [field]: value };
    setDraft({ ...draft, [group]: list });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!draft.razao?.trim()) {
      setFormError('Informe a Razão Social ou Nome da Entidade Cultural.');
      setActiveTab('identificacao');
      return;
    }
    if (!draft.municipio?.trim()) {
      setFormError('Informe o Município de atuação da entidade.');
      setActiveTab('identificacao');
      return;
    }
    if (!draft.categories || draft.categories.length === 0) {
      setFormError('Selecione pelo menos uma Categoria Cultural de atuação.');
      setActiveTab('identificacao');
      return;
    }
    if (!draft.repEmail?.trim() || !draft.repEmail.includes('@')) {
      setFormError('Informe um e-mail institucional válido para receber alertas automáticos.');
      setActiveTab('dirigentes');
      return;
    }

    setSaving(true);
    try {
      await onSaveEntity({ ...draft, uf, regiao }, isCreatingNew || !entity);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Falha ao salvar entidade.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Cabeçalho da Entidade */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              {isCreatingNew || !entity
                ? 'Etapa 1 · Primeiro Cadastro de Entidade Cultural'
                : `Perfil Institucional · ${regiao} (${uf})`}
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {isCreatingNew || !entity
                ? 'Cadastrar Entidade Cultural na Plataforma Konnekti'
                : draft.razao || 'Entidade Cultural'}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Preencha dados cadastrais, região geográfica, categorias culturais, representante legal, e-mail de alertas e documentação SICAF para ativar o Match em tempo real.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-right">
              <div className="text-[11px] font-medium text-slate-500">Habilitação SICAF</div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                {sicafPct}% ({validDocsCount}/{allDocs.length})
              </div>
            </div>

            {(isCreatingNew || !entity) && (
              <button
                type="button"
                onClick={applyRegionalPreset}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Preencher Modelo Regional
              </button>
            )}

            {isCreatingNew && entity && onCancelNew && (
              <button
                type="button"
                onClick={onCancelNew}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Cancelar
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {saving
                ? 'Salvando e Avaliando Match...'
                : isCreatingNew || !entity
                  ? 'Salvar Entidade & Ativar Match'
                  : 'Salvar Alterações'}
            </button>
          </div>
        </div>

        {formError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
            {formError}
          </div>
        )}

        {/* Sub-abas segmentadas */}
        <div className="flex flex-wrap gap-1.5 mt-6 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              ['identificacao', '1. Identificação, Região & Categorias'],
              ['dirigentes', '2. Dirigentes & Alertas por E-mail'],
              ['juridica', '3. Habilitação Jurídica (6 Docs)'],
              ['fiscal', '4. Regularidade Fiscal & CNDs (5 Certidões)'],
            ] as Array<[SicafTab, string]>
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tabKey
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: IDENTIFICAÇÃO, REGIÃO GEOGRÁFICA E CATEGORIAS CULTURAIS */}
      {activeTab === 'identificacao' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Identificação Institucional, Domicílio Geográfico e Linguagens Culturais
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              Tempo de constituição: {anos} anos · Região {regiao}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Razão Social / Nome da Entidade Cultural *
              </label>
              <input
                type="text"
                required
                value={draft.razao || ''}
                onChange={(e) => setDraft({ ...draft, razao: e.target.value })}
                placeholder="Ex.: Associação Cultural e Ponto de Cultura..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nome Fantasia / Coletivo
              </label>
              <input
                type="text"
                value={draft.fantasia || ''}
                onChange={(e) => setDraft({ ...draft, fantasia: e.target.value })}
                placeholder="Nome de divulgação"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                CNPJ ou CPF do Proponente
              </label>
              <input
                type="text"
                value={draft.cnpj || ''}
                onChange={(e) => setDraft({ ...draft, cnpj: e.target.value })}
                placeholder="00.000.000/0001-00"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Data de Fundação / Abertura
              </label>
              <input
                type="date"
                value={draft.fundacao || ''}
                onChange={(e) => setDraft({ ...draft, fundacao: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Natureza Jurídica
              </label>
              <select
                value={draft.natureza || 'OSC_ASSOCIACAO'}
                onChange={(e) =>
                  setDraft({ ...draft, natureza: e.target.value as EntityNatureType })
                }
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {Object.entries(ENTITY_NATURE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Estado (UF) *
              </label>
              <select
                value={uf}
                onChange={(e) => {
                  const nextUf = e.target.value;
                  setDraft({
                    ...draft,
                    uf: nextUf,
                    regiao: UF_TO_REGION[nextUf] || 'Nacional',
                  });
                }}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 font-semibold"
              >
                {BRAZILIAN_UFS.map((code) => (
                  <option key={code} value={code}>
                    {code} — Região {UF_TO_REGION[code]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Município Sede *
              </label>
              <input
                type="text"
                required
                value={draft.municipio || ''}
                onChange={(e) => setDraft({ ...draft, municipio: e.target.value })}
                placeholder="Ex.: Natal, Recife, Fortaleza, Belém"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Região Geográfica (Automática pela UF)
              </label>
              <input
                type="text"
                readOnly
                value={regiao}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-semibold"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Endereço Completo (Logradouro, Bairro, CEP)
              </label>
              <input
                type="text"
                value={draft.endereco || ''}
                onChange={(e) => setDraft({ ...draft, endereco: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Inscrição Municipal (CIM / SEMUT)
              </label>
              <input
                type="text"
                value={draft.cim || ''}
                onChange={(e) => setDraft({ ...draft, cim: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                CNAE Principal e Secundários
              </label>
              <input
                type="text"
                value={draft.cnae || ''}
                onChange={(e) => setDraft({ ...draft, cnae: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ID Mapa Cultural
              </label>
              <input
                type="text"
                value={draft.mapaCultural || ''}
                onChange={(e) => setDraft({ ...draft, mapaCultural: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Cadastro Transferegov / SALIC
              </label>
              <input
                type="text"
                value={draft.transferegov || ''}
                onChange={(e) => setDraft({ ...draft, transferegov: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Conta Bancária Exclusiva
              </label>
              <input
                type="text"
                value={draft.banco || ''}
                onChange={(e) => setDraft({ ...draft, banco: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          {/* Seleção de Categorias Culturais */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Categorias Culturais e Áreas de Atuação * (usadas diretamente no Motor de Match)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Selecione uma ou mais linguagens em que a entidade atua e realiza projetos.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {CULTURAL_CATEGORIES.map((cat) => {
                const selected = (draft.categories || []).includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-2.5 text-left text-xs font-medium rounded-lg border transition-colors ${
                      selected
                        ? 'bg-blue-50 border-blue-600 text-blue-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="mr-1.5 font-mono">{selected ? '✓' : '+'}</span>
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DIRIGENTES, PORTFÓLIO E CONFIGURAÇÃO DE ALERTAS POR E-MAIL */}
      {activeTab === 'dirigentes' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Representante Legal, Diretoria e Preferências de Notificação por E-mail
            </h3>
            <span className="text-xs font-mono text-slate-600">
              Mandato até {formatDateBR(draft.repMandatoFim || '')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nome Completo do Representante Legal
              </label>
              <input
                type="text"
                value={draft.repNome || ''}
                onChange={(e) => setDraft({ ...draft, repNome: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                CPF do Representante
              </label>
              <input
                type="text"
                value={draft.repCpf || ''}
                onChange={(e) => setDraft({ ...draft, repCpf: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                RG / Órgão Expedidor
              </label>
              <input
                type="text"
                value={draft.repRg || ''}
                onChange={(e) => setDraft({ ...draft, repRg: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Cargo Estatutário
              </label>
              <input
                type="text"
                value={draft.repCargo || ''}
                onChange={(e) => setDraft({ ...draft, repCargo: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Início do Mandato (Ata)
              </label>
              <input
                type="date"
                value={draft.repMandatoInicio || ''}
                onChange={(e) => setDraft({ ...draft, repMandatoInicio: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Término do Mandato (Ata)
              </label>
              <input
                type="date"
                value={draft.repMandatoFim || ''}
                onChange={(e) => setDraft({ ...draft, repMandatoFim: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Telefone / WhatsApp
              </label>
              <input
                type="text"
                value={draft.repTelefone || ''}
                onChange={(e) => setDraft({ ...draft, repTelefone: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                E-mail Oficial para Recebimento Automático de Editais Compatíveis *
              </label>
              <input
                type="email"
                required
                value={draft.repEmail || ''}
                onChange={(e) => setDraft({ ...draft, repEmail: e.target.value })}
                placeholder="contato@entidadecultural.org.br"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Portfólio Cultural e Histórico Regional da Entidade
              </label>
              <textarea
                rows={3}
                value={draft.portfolio || ''}
                onChange={(e) => setDraft({ ...draft, portfolio: e.target.value })}
                placeholder="Descreva projetos anteriores, prêmios, festivais, oficinas e impacto territorial..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                Notificações Automáticas por E-mail
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.notificationsEnabled ?? true}
                  onChange={(e) =>
                    setDraft({ ...draft, notificationsEnabled: e.target.checked })
                  }
                  className="mt-0.5 rounded text-blue-700 focus:ring-blue-700"
                />
                <span>
                  Enviar e-mail automaticamente sempre que novas coletas (APIs ou scraping) identificarem oportunidades compatíveis.
                </span>
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Score Mínimo de Match para Disparar E-mail:{' '}
                  <span className="font-mono font-bold text-blue-700">
                    {draft.minMatchScore || 70}%
                  </span>
                </label>
                <input
                  type="range"
                  min={45}
                  max={95}
                  step={5}
                  value={draft.minMatchScore || 70}
                  onChange={(e) =>
                    setDraft({ ...draft, minMatchScore: Number(e.target.value) })
                  }
                  className="w-full accent-blue-700"
                />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="text-xs font-bold text-slate-900">
                Declaração de Não Impedimento (MROSC & Leis de Incentivo)
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!draft.naoImpedimento}
                  onChange={(e) =>
                    setDraft({ ...draft, naoImpedimento: e.target.checked })
                  }
                  className="mt-0.5 rounded text-emerald-700 focus:ring-emerald-700"
                />
                <span>
                  Declaro que a entidade e seus dirigentes não integram comissões julgadoras nem possuem vedações legais previstas na Lei nº 13.019/2014 e na LC nº 240/2024.
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3 & 4: DOCUMENTOS JURÍDICOS E CNDs */}
      {(activeTab === 'juridica' || activeTab === 'fiscal') && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              {activeTab === 'juridica'
                ? 'Habilitação Jurídica & Portfólio (6 Documentos)'
                : 'Regularidade Fiscal, Previdenciária e Trabalhista (5 CNDs)'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Os arquivos anexados aqui compõem automaticamente o dossiê exportado em .ZIP e elevam a pontuação de prontidão no Match.
            </p>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
            {(activeTab === 'juridica'
              ? draft.docsJuridica || []
              : draft.docsFiscal || []
            ).map((doc, idx) => {
              const group = activeTab === 'juridica' ? 'docsJuridica' : 'docsFiscal';
              const hasBinary = Boolean(uploadedFilesMemory[doc.id]);
              return (
                <div
                  key={doc.id}
                  className="p-4 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{doc.nome}</div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span
                        className={`font-semibold ${
                          doc.status === 'Válido'
                            ? 'text-emerald-700'
                            : doc.status === 'Pendente'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {doc.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {doc.fileName || 'Sem arquivo anexado'}
                      </span>
                      {hasBinary && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-700 font-medium">Anexo pronto p/ .ZIP</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 shrink-0">
                    <select
                      value={doc.status}
                      onChange={(e) =>
                        updateDoc(group, idx, 'status', e.target.value as SicafDoc['status'])
                      }
                      className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Válido">Válido</option>
                      <option value="Pendente">Pendente</option>
                      <option value="Vencido">Vencido</option>
                    </select>

                    <input
                      type="text"
                      value={doc.validade}
                      placeholder="Validade (AAAA-MM-DD)"
                      onChange={(e) => updateDoc(group, idx, 'validade', e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />

                    <input
                      type="text"
                      value={doc.codigo}
                      placeholder="Código autenticidade"
                      onChange={(e) => updateDoc(group, idx, 'codigo', e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />

                    <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold text-center whitespace-nowrap">
                      Anexar PDF
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          onUploadDocFile(doc.id, file);
                          const list = [...(draft[group] || [])];
                          list[idx] = {
                            ...list[idx],
                            fileName: file.name,
                            status: 'Válido',
                          };
                          setDraft({ ...draft, [group]: list });
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </form>
  );
};
