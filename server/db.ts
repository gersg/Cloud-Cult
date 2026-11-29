import fs from 'node:fs';
import path from 'node:path';
import type {
  CulturalEntity,
  DossierState,
  EditalOpportunity,
  EmailNotificationLog,
  HarvestLog,
  SicafDoc,
} from '../src/shared/types.ts';

export interface DatabaseSchema {
  entities: CulturalEntity[];
  editais: EditalOpportunity[];
  harvestLogs: HarvestLog[];
  notifications: EmailNotificationLog[];
  notifiedPairs: string[];
  dossierStates: Record<string, DossierState>;
  lastAutoHarvestAt: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'konnekti-db.json');

export function createDefaultSicafDocs(): {
  docsJuridica: SicafDoc[];
  docsFiscal: SicafDoc[];
} {
  return {
    docsJuridica: [
      {
        id: 'doc_cnpj',
        nome: 'Comprovante de Inscrição e Situação Cadastral (Cartão CNPJ)',
        status: 'Válido',
        validade: '2027-12-31',
        codigo: '',
        fileName: '',
      },
      {
        id: 'doc_estatuto',
        nome: 'Estatuto Social Consolidado e Registrado em Cartório',
        status: 'Pendente',
        validade: 'Indeterminado',
        codigo: '',
        fileName: '',
      },
      {
        id: 'doc_ata',
        nome: 'Ata de Eleição e Posse da Diretoria Atual em Exercício',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
      {
        id: 'doc_rg_rep',
        nome: 'Documento Oficial com Foto (RG e CPF) do Representante Legal',
        status: 'Válido',
        validade: 'Indeterminado',
        codigo: '',
        fileName: '',
      },
      {
        id: 'doc_endereco',
        nome: 'Comprovante de Domicílio Fiscal no Município (Conta / IPTU)',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
      {
        id: 'doc_portfolio',
        nome: 'Portfólio Cultural e Comprovante de Cadastro no Mapa Cultural',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
    ],
    docsFiscal: [
      {
        id: 'cnd_federal',
        nome: 'Certidão Negativa de Débitos Federais e Dívida Ativa da União (PGFN/RFB)',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
      {
        id: 'cnd_estadual',
        nome: 'Certidão Conjunta Negativa de Débitos Estaduais (SEFAZ / PGE)',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
      {
        id: 'cnd_municipal',
        nome: 'Certidão Negativa de Débitos Municipais (SEMUT / Fazenda Municipal)',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
      {
        id: 'cnd_fgts',
        nome: 'Certificado de Regularidade do FGTS (CRF / Caixa Econômica Federal)',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
      {
        id: 'cnd_trabalhista',
        nome: 'Certidão Negativa de Débitos Trabalhistas (CNDT / TST)',
        status: 'Pendente',
        validade: '',
        codigo: '',
        fileName: '',
      },
    ],
  };
}

function getInitialDb(): DatabaseSchema {
  return {
    entities: [],
    editais: [],
    harvestLogs: [],
    notifications: [],
    notifiedPairs: [],
    dossierStates: {},
    lastAutoHarvestAt: null,
  };
}

let cachedDb: DatabaseSchema | null = null;

export function readDb(): DatabaseSchema {
  if (cachedDb) {
    return cachedDb;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      cachedDb = {
        ...getInitialDb(),
        ...parsed,
        entities: Array.isArray(parsed.entities) ? parsed.entities : [],
        editais: Array.isArray(parsed.editais) ? parsed.editais : [],
        harvestLogs: Array.isArray(parsed.harvestLogs) ? parsed.harvestLogs : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        notifiedPairs: Array.isArray(parsed.notifiedPairs) ? parsed.notifiedPairs : [],
        dossierStates: parsed.dossierStates && typeof parsed.dossierStates === 'object' ? parsed.dossierStates : {},
      };
      return cachedDb;
    }
  } catch (err) {
    console.error('[DB] Erro ao carregar konnekti-db.json:', err);
  }
  cachedDb = getInitialDb();
  writeDb(cachedDb);
  return cachedDb;
}

export function writeDb(nextDb: DatabaseSchema): void {
  cachedDb = nextDb;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextDb, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_FILE);
  } catch (err) {
    console.error('[DB] Erro ao persistir konnekti-db.json:', err);
  }
}
