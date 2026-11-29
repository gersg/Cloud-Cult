import {
  CULTURAL_CATEGORIES,
  UF_TO_REGION,
  type CulturalEntity,
  type EditalOpportunity,
  type MatchCriterion,
  type MatchResult,
} from '../../src/shared/types.ts';

function normalizeText(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function calculateEntityYears(fundacaoIso: string): number {
  if (!fundacaoIso) return 0;
  const start = new Date(fundacaoIso);
  if (Number.isNaN(start.getTime())) return 0;
  const now = new Date();
  const diffMs = now.getTime() - start.getTime();
  return Math.max(0, +(diffMs / (1000 * 60 * 60 * 24 * 365.25)).toFixed(1));
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'Música': ['musica', 'musical', 'orquestra', 'banda', 'show', 'canto', 'som', 'festival de musica', 'sonoro'],
  'Literatura & Livro': ['literatura', 'livro', 'leitura', 'poesia', 'escritor', 'biblioteca', 'editorial', 'sarau', 'rima'],
  'Artes Cênicas (Teatro/Dança/Circo)': ['teatro', 'danca', 'circo', 'cenica', 'espetaculo', 'dramaturgia', 'ator', 'palco'],
  'Artes Visuais & Design': ['artes visuais', 'exposicao', 'galeria', 'pintura', 'escultura', 'fotografia', 'design', 'grafite', 'mural'],
  'Audiovisual & Cinema': ['audiovisual', 'cinema', 'filme', 'curta', 'longa', 'documentario', 'video', 'animacao', 'mostra de cinema'],
  'Patrimônio & Memória': ['patrimonio', 'memoria', 'museu', 'acervo', 'historico', 'restauro', 'arquivo', 'arquitetura'],
  'Culturas Populares & Tradicionais': ['cultura popular', 'folclore', 'tradicional', 'quilombola', 'indigena', 'capoeira', 'carnaval', 'sao joao', 'artesanato', 'ponto de cultura', 'cultura viva'],
  'Formação & Educação Cultural': ['formacao', 'oficina', 'capacitacao', 'educacao', 'bolsa', 'residencia', 'workshop', 'escola'],
  'Economia Criativa & Inovação': ['economia criativa', 'inovacao', 'jogos', 'games', 'tecnologia cultural', 'empreendedorismo', 'moda', 'gastronomia'],
  'Socioambiental & Clima': ['socioambiental', 'ambiental', 'clima', 'sustentabilidade', 'ecologia', 'territorio', 'comunidade'],
};

export function inferCategoriesFromText(text: string): string[] {
  const norm = normalizeText(text);
  const found: string[] = [];
  for (const category of CULTURAL_CATEGORIES) {
    const keywords = CATEGORY_KEYWORDS[category] || [];
    if (keywords.some((kw) => norm.includes(kw))) {
      found.push(category);
    }
  }
  if (found.length === 0) {
    // Chamada multiárea ou fomento cultural amplo
    if (
      norm.includes('cultura') ||
      norm.includes('artist') ||
      norm.includes('fomento') ||
      norm.includes('pnab') ||
      norm.includes('aldir blanc') ||
      norm.includes('lei paulo gustavo') ||
      norm.includes('rouanet') ||
      norm.includes('premio')
    ) {
      return ['Cultura Geral / Multiáreas'];
    }
  }
  return found.length > 0 ? found : ['Cultura Geral / Multiáreas'];
}

export function inferRegionAndUf(text: string, fallbackUf = '', fallbackRegion: EditalOpportunity['regiao'] = 'Nacional'): {
  uf: string;
  regiao: EditalOpportunity['regiao'];
} {
  const upper = (text || '').toUpperCase();
  if (fallbackUf && UF_TO_REGION[fallbackUf.toUpperCase()]) {
    const uf = fallbackUf.toUpperCase();
    return { uf, regiao: UF_TO_REGION[uf] };
  }

  // Look for explicit "/UF" or "- UF" or state names
  const ufMatch = upper.match(/(?:\/|-|\s|\()(AC|AL|AM|AP|BA|CE|DF|ES|GO|MA|MG|MS|MT|PA|PB|PE|PI|PR|RJ|RN|RO|RR|RS|SC|SE|SP|TO)(?:\)|\s|,|$)/);
  if (ufMatch && UF_TO_REGION[ufMatch[1]]) {
    return { uf: ufMatch[1], regiao: UF_TO_REGION[ufMatch[1]] };
  }

  const stateNames: Array<[RegExp, string]> = [
    [/RIO GRANDE DO NORTE|NATAL\b|MOSSORO/, 'RN'],
    [/CEARA|FORTALEZA/, 'CE'],
    [/PERNAMBUCO|RECIFE/, 'PE'],
    [/BAHIA|SALVADOR/, 'BA'],
    [/PARAIBA|JOAO PESSOA/, 'PB'],
    [/MARANHAO|SAO LUIS/, 'MA'],
    [/SAO PAULO/, 'SP'],
    [/RIO DE JANEIRO/, 'RJ'],
    [/MINAS GERAIS|BELO HORIZONTE/, 'MG'],
    [/RIO GRANDE DO SUL|PORTO ALEGRE/, 'RS'],
    [/PARANA|CURITIBA/, 'PR'],
    [/SANTA CATARINA|FLORIANOPOLIS/, 'SC'],
    [/DISTRITO FEDERAL|BRASILIA/, 'DF'],
    [/GOIAS|GOIANIA/, 'GO'],
    [/AMAZONAS|MANAUS/, 'AM'],
    [/PARA\b|BELEM/, 'PA'],
  ];

  for (const [regex, uf] of stateNames) {
    if (regex.test(upper)) {
      return { uf, regiao: UF_TO_REGION[uf] };
    }
  }

  return { uf: fallbackUf || 'BR', regiao: fallbackRegion };
}

export function computeMatch(entity: CulturalEntity, edital: EditalOpportunity): MatchResult {
  const checks: MatchCriterion[] = [];
  let score = 0;

  // 1. REGIAO GEOGRAFICA (até 35 pontos)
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
    regionMatchLabel = `Edital focado em ${edital.uf && edital.uf !== 'BR' ? `${edital.uf} (${edital.regiao})` : edital.regiao}`;
  }
  score += geoPoints;
  checks.push({
    ok: geoOk,
    label: 'Região Geográfica',
    points: geoPoints,
    maxPoints: 35,
    detail: regionMatchLabel,
  });

  // 2. CATEGORIAS CULTURAIS (até 35 pontos)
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
    catDetail = 'Edital multiáreas compatível com atuação cultural da entidade';
  } else {
    catPoints = 5;
    catOk = false;
    catDetail = `Edital voltado a: ${edital.categories.join(', ')}`;
  }
  score += catPoints;
  checks.push({
    ok: catOk,
    label: 'Categorias Culturais',
    points: catPoints,
    maxPoints: 35,
    detail: catDetail,
  });

  // 3. NATUREZA JURIDICA E TEMPO DE CONSTITUICAO (até 15 pontos)
  const years = calculateEntityYears(entity.fundacao);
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
        ? `Natureza compatível (${years} anos de constituição)`
        : !natureOk
          ? 'Natureza jurídica da entidade diverge do público-alvo do edital'
          : `CNPJ com ${years} anos (mínimo exigido: ${edital.minAnosCnpj} ano(s))`,
  });

  // 4. PRONTIDAO DOCUMENTAL SICAF & CNDS (até 15 pontos)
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
    detail: `${validDocs}/${allDocs.length} documentos válidos · Declaração ética ${entity.naoImpedimento ? 'assinada' : 'pendente'}`,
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
