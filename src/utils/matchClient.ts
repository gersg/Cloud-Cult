import {
  UF_TO_REGION,
  type CulturalEntity,
  type EditalOpportunity,
  type MatchCriterion,
  type MatchResult,
} from '../shared/types';

function normalizeText(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function calculateYearsFromDate(isoDate: string): number {
  if (!isoDate) return 0;
  const start = new Date(isoDate);
  if (Number.isNaN(start.getTime())) return 0;
  const diff = Date.now() - start.getTime();
  return Math.max(0, +(diff / (1000 * 60 * 60 * 24 * 365.25)).toFixed(1));
}

export function formatBRL(val: number): string {
  return Number(val || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate || isoDate === 'Indeterminado') return isoDate || '—';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'Música': ['musica', 'musical', 'orquestra', 'banda', 'show', 'canto', 'som', 'sonoro'],
  'Literatura & Livro': ['literatura', 'livro', 'leitura', 'poesia', 'escritor', 'biblioteca', 'editorial', 'sarau', 'rima'],
  'Artes Cênicas (Teatro/Dança/Circo)': ['teatro', 'danca', 'circo', 'cenica', 'espetaculo', 'dramaturgia', 'ator', 'palco'],
  'Artes Visuais & Design': ['artes visuais', 'exposicao', 'galeria', 'pintura', 'escultura', 'fotografia', 'design', 'grafite', 'mural'],
  'Audiovisual & Cinema': ['audiovisual', 'cinema', 'filme', 'curta', 'longa', 'documentario', 'video', 'animacao'],
  'Patrimônio & Memória': ['patrimonio', 'memoria', 'museu', 'acervo', 'historico', 'restauro', 'arquivo', 'arquitetura'],
  'Culturas Populares & Tradicionais': ['cultura popular', 'folclore', 'tradicional', 'quilombola', 'indigena', 'capoeira', 'carnaval', 'sao joao', 'artesanato', 'ponto de cultura', 'cultura viva'],
  'Formação & Educação Cultural': ['formacao', 'oficina', 'capacitacao', 'educacao', 'bolsa', 'residencia', 'workshop', 'escola'],
  'Economia Criativa & Inovação': ['economia criativa', 'inovacao', 'jogos', 'games', 'tecnologia cultural', 'empreendedorismo', 'moda', 'gastronomia'],
  'Socioambiental & Clima': ['socioambiental', 'ambiental', 'clima', 'sustentabilidade', 'ecologia', 'territorio', 'comunidade'],
};

export function computeClientMatch(entity: CulturalEntity, edital: EditalOpportunity): MatchResult {
  const checks: MatchCriterion[] = [];
  let score = 0;

  const entityMun = normalizeText(entity.municipio);
  const editalMun = normalizeText(edital.municipio);
  const entityUf = (entity.uf || '').toUpperCase().trim();
  const editalUf = (edital.uf || '').toUpperCase().trim();
  const entityRegiao = entity.regiao || (entityUf ? UF_TO_REGION[entityUf] : 'Nacional');

  let geoPoints = 0;
  let regionMatchLabel = 'Região diferente';
  let geoOk = false;

  if (editalMun && entityMun && (editalMun.includes(entityMun) || entityMun.includes(editalMun)) && (!editalUf || editalUf === entityUf)) {
    geoPoints = 35;
    geoOk = true;
    regionMatchLabel = `Município exato (${entity.municipio}/${entityUf})`;
  } else if (editalUf && entityUf && editalUf === entityUf) {
    geoPoints = 30;
    geoOk = true;
    regionMatchLabel = `Mesmo Estado (${entityUf})`;
  } else if (edital.regiao === 'Nacional' || editalUf === 'BR') {
    geoPoints = 28;
    geoOk = true;
    regionMatchLabel = 'Abrangência Nacional (Todo o Brasil)';
  } else if (edital.regiao && entityRegiao && edital.regiao === entityRegiao) {
    geoPoints = 22;
    geoOk = true;
    regionMatchLabel = `Mesma Macrorregião (${entityRegiao})`;
  } else {
    geoPoints = 0;
    geoOk = false;
    regionMatchLabel = `Edital voltado a ${edital.uf && edital.uf !== 'BR' ? `${edital.uf} (${edital.regiao})` : edital.regiao}`;
  }
  score += geoPoints;
  checks.push({
    ok: geoOk,
    label: 'Região Geográfica',
    points: geoPoints,
    maxPoints: 35,
    detail: regionMatchLabel,
  });

  const entityCats = entity.categories || [];
  const editalText = `${edital.titulo} ${edital.resumo} ${edital.categories.join(' ')}`;
  const isGeneralCultural = edital.categories.includes('Cultura Geral / Multiáreas') || edital.categories.length === 0;

  const matchedCategories = entityCats.filter((cat) => {
    if (edital.categories.includes(cat)) return true;
    const kws = CATEGORY_KEYWORDS[cat] || [];
    const normText = normalizeText(editalText);
    return kws.some((kw) => normText.includes(kw));
  });

  let catPoints = 0;
  let catOk = false;
  let catDetail = '';

  if (matchedCategories.length > 0) {
    catPoints = Math.min(35, 25 + matchedCategories.length * 5);
    catOk = true;
    catDetail = `Afinidade direta: ${matchedCategories.join(', ')}`;
  } else if (isGeneralCultural && entityCats.length > 0) {
    catPoints = 25;
    catOk = true;
    catDetail = 'Edital multiáreas compatível com atuação da entidade';
  } else {
    catPoints = 5;
    catOk = false;
    catDetail = `Foco em: ${edital.categories.join(', ')}`;
  }
  score += catPoints;
  checks.push({
    ok: catOk,
    label: 'Categorias Culturais',
    points: catPoints,
    maxPoints: 35,
    detail: catDetail,
  });

  const years = calculateYearsFromDate(entity.fundacao);
  const natureOk =
    !edital.acceptedEntityTypes ||
    edital.acceptedEntityTypes.length === 0 ||
    edital.acceptedEntityTypes.includes(entity.natureza);
  const yearsOk = years >= (edital.minAnosCnpj || 0);

  let legalPoints = 0;
  if (natureOk && yearsOk) legalPoints = 15;
  else if (natureOk || yearsOk) legalPoints = 8;

  score += legalPoints;
  checks.push({
    ok: natureOk && yearsOk,
    label: 'Perfil Jurídico & CNPJ',
    points: legalPoints,
    maxPoints: 15,
    detail:
      natureOk && yearsOk
        ? `Natureza compatível (${years} anos de CNPJ)`
        : !natureOk
          ? 'Natureza jurídica diverge do edital'
          : `CNPJ com ${years} anos (mín.: ${edital.minAnosCnpj})`,
  });

  const allDocs = [...(entity.docsJuridica || []), ...(entity.docsFiscal || [])];
  const validDocs = allDocs.filter((d) => d.status === 'Válido').length;
  const docRatio = allDocs.length > 0 ? validDocs / allDocs.length : 0;
  const cndFed = entity.docsFiscal?.find((d) => d.id === 'cnd_federal')?.status === 'Válido';
  const cndMun = entity.docsFiscal?.find((d) => d.id === 'cnd_municipal')?.status === 'Válido';
  const docPoints = Math.round(docRatio * 12) + (entity.naoImpedimento ? 3 : 0);
  const docsOk = docRatio >= 0.6 && (edital.esfera === 'Municipal' ? cndMun : cndFed || docRatio >= 0.7);

  score += docPoints;
  checks.push({
    ok: docsOk,
    label: 'Habilitação SICAF & CNDs',
    points: docPoints,
    maxPoints: 15,
    detail: `${validDocs}/${allDocs.length} docs válidos · Declaração ${entity.naoImpedimento ? 'assinada' : 'pendente'}`,
  });

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const level: MatchResult['level'] = finalScore >= 75 ? 'alto' : finalScore >= 50 ? 'medio' : 'baixo';

  return {
    editalId: edital.id,
    entityId: entity.id,
    score: finalScore,
    level,
    matchedCategories,
    regionMatchLabel,
    checks,
  };
}
