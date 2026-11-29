export type BrazilianMacroRegion =
  | 'Nacional'
  | 'Norte'
  | 'Nordeste'
  | 'Centro-Oeste'
  | 'Sudeste'
  | 'Sul';

export const MACRO_REGIONS: BrazilianMacroRegion[] = [
  'Nacional',
  'Nordeste',
  'Norte',
  'Centro-Oeste',
  'Sudeste',
  'Sul',
];

export const UF_TO_REGION: Record<string, BrazilianMacroRegion> = {
  AC: 'Norte',
  AM: 'Norte',
  AP: 'Norte',
  PA: 'Norte',
  RO: 'Norte',
  RR: 'Norte',
  TO: 'Norte',
  AL: 'Nordeste',
  BA: 'Nordeste',
  CE: 'Nordeste',
  MA: 'Nordeste',
  PB: 'Nordeste',
  PE: 'Nordeste',
  PI: 'Nordeste',
  RN: 'Nordeste',
  SE: 'Nordeste',
  DF: 'Centro-Oeste',
  GO: 'Centro-Oeste',
  MS: 'Centro-Oeste',
  MT: 'Centro-Oeste',
  ES: 'Sudeste',
  MG: 'Sudeste',
  RJ: 'Sudeste',
  SP: 'Sudeste',
  PR: 'Sul',
  RS: 'Sul',
  SC: 'Sul',
};

export const BRAZILIAN_UFS = Object.keys(UF_TO_REGION).sort();

export const CULTURAL_CATEGORIES = [
  'Música',
  'Literatura & Livro',
  'Artes Cênicas (Teatro/Dança/Circo)',
  'Artes Visuais & Design',
  'Audiovisual & Cinema',
  'Patrimônio & Memória',
  'Culturas Populares & Tradicionais',
  'Formação & Educação Cultural',
  'Economia Criativa & Inovação',
  'Socioambiental & Clima',
] as const;

export type CulturalCategory = (typeof CULTURAL_CATEGORIES)[number];

export type EntityNatureType =
  | 'OSC_ASSOCIACAO'
  | 'FUNDACAO_PRIVADA'
  | 'COLETIVO_CULTURAL'
  | 'EMPRESA_CULTURAL'
  | 'MEI'
  | 'PF';

export const ENTITY_NATURE_LABELS: Record<EntityNatureType, string> = {
  OSC_ASSOCIACAO: 'Associação Privada / OSC sem Fins Lucrativos',
  FUNDACAO_PRIVADA: 'Fundação Privada Cultural / Socioambiental',
  COLETIVO_CULTURAL: 'Coletivo / Ponto de Cultura',
  EMPRESA_CULTURAL: 'Empresa / Produtora Cultural (Ltda/SLU)',
  MEI: 'Microempreendedor Individual (MEI Cultural)',
  PF: 'Pessoa Física (Artista / Produtor Independente)',
};

export interface SicafDoc {
  id: string;
  nome: string;
  status: 'Válido' | 'Pendente' | 'Vencido';
  validade: string;
  codigo: string;
  fileName: string;
}

export interface CulturalEntity {
  id: string;
  razao: string;
  fantasia: string;
  cnpj: string;
  fundacao: string;
  natureza: EntityNatureType;
  cnae: string;
  cim: string;
  endereco: string;
  municipio: string;
  uf: string;
  regiao: BrazilianMacroRegion;
  categories: string[];
  mapaCultural: string;
  transferegov: string;
  banco: string;
  repNome: string;
  repCpf: string;
  repRg: string;
  repCargo: string;
  repMandatoInicio: string;
  repMandatoFim: string;
  repTelefone: string;
  repEmail: string;
  portfolio: string;
  naoImpedimento: boolean;
  notificationsEnabled: boolean;
  minMatchScore: number;
  docsJuridica: SicafDoc[];
  docsFiscal: SicafDoc[];
  createdAt: string;
  updatedAt: string;
}

export type EditalSourceMethod = 'API' | 'SCRAPER';

export interface EditalOpportunity {
  id: string;
  externalId: string;
  titulo: string;
  orgao: string;
  plataforma: string;
  sourceName: string;
  sourceMethod: EditalSourceMethod;
  esfera: 'Municipal' | 'Estadual' | 'Federal' | 'Privado/ESG';
  regiao: BrazilianMacroRegion;
  uf: string;
  municipio: string;
  categories: string[];
  prazo: string;
  publishedAt: string;
  teto: number;
  contrapartidaMinPct: number;
  minAnosCnpj: number;
  acceptedEntityTypes: EntityNatureType[];
  normativa: string;
  resumo: string;
  url: string;
  fetchedAt: string;
}

export interface MatchCriterion {
  ok: boolean;
  label: string;
  points: number;
  maxPoints: number;
  detail: string;
}

export interface MatchResult {
  editalId: string;
  entityId: string;
  score: number;
  level: 'alto' | 'medio' | 'baixo';
  matchedCategories: string[];
  regionMatchLabel: string;
  checks: MatchCriterion[];
}

export interface HarvestLog {
  id: string;
  sourceName: string;
  method: EditalSourceMethod;
  url: string;
  status: 'ok' | 'error';
  itemsFound: number;
  newItemsAdded: number;
  durationMs: number;
  error?: string;
  timestamp: string;
}

export interface EmailNotificationLog {
  id: string;
  entityId: string;
  entityName: string;
  recipientEmail: string;
  subject: string;
  matchedEditalIds: string[];
  matchedTitles: string[];
  matchedCount: number;
  status: 'sent' | 'failed';
  transportMode: 'smtp' | 'ethereal';
  messageId?: string;
  previewUrl?: string;
  error?: string;
  sentAt: string;
}

export interface DossierProject {
  titulo: string;
  periodo: string;
  local: string;
  processo: string;
  publico: string;
  justificativa: string;
  metas: string;
  acessibilidade: string;
}

export interface BudgetItem {
  id: number;
  categoria: string;
  item: string;
  solicitado: number;
  proprio: number;
  tipoExcecao: boolean;
}

export interface DossierState {
  selectedEditalId: string;
  project: DossierProject;
  budget: BudgetItem[];
}
