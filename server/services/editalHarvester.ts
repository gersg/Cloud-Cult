import * as cheerio from 'cheerio';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  UF_TO_REGION,
  type BrazilianMacroRegion,
  type EditalOpportunity,
  type EntityNatureType,
  type HarvestLog,
} from '../../src/shared/types.ts';
import { inferCategoriesFromText, inferRegionAndUf } from './matchEngine.ts';

const USER_AGENT =
  'KonnektiBot/1.0 (+https://konnekti.org.br; Plataforma Cultural Regional)';

function cleanText(input: string | undefined | null): string {
  return (input || '').replace(/\s+/g, ' ').trim();
}

function makeStableId(prefix: string, uniqueKey: string): string {
  let hash = 0;
  for (let i = 0; i < uniqueKey.length; i++) {
    hash = (hash * 31 + uniqueKey.charCodeAt(i)) >>> 0;
  }
  return `${prefix}-${hash.toString(36)}`;
}

function formatDateField(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw.slice(0, 10);
  if (typeof raw === 'object' && raw !== null && 'date' in raw) {
    const d = (raw as { date?: string }).date;
    return typeof d === 'string' ? d.slice(0, 10) : '';
  }
  return '';
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      const v4 = lower.replace('::ffff:', '');
      if (net.isIPv4(v4)) return isPrivateOrReservedIp(v4);
    }
    return false;
  }
  return true;
}

export async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL inválida. Informe um endereço completo com https:// ou http://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Somente protocolos HTTP e HTTPS são permitidos.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Endereços locais ou internos não são permitidos.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Endereços IP privados ou reservados não são permitidos.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(hostname, { all: true });
  if (!resolved.length) {
    throw new Error('Não foi possível resolver o domínio informado.');
  }
  for (const record of resolved) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('O domínio aponta para endereço interno não permitido.');
    }
  }
  return parsed;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 9000,
  accept = 'application/json, text/html;q=0.9,*/*;q=0.8',
  maxRedirects = 3
): Promise<Response> {
  let currentUrl = url;
  for (let i = 0; i <= maxRedirects; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: accept,
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) return res;
        const nextUrl = new URL(location, currentUrl).toString();
        await validateSafePublicUrl(nextUrl);
        currentUrl = nextUrl;
        continue;
      }
      return res;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Limite de redirecionamentos excedido.');
}

interface MapasConfig {
  sourceName: string;
  baseUrl: string;
  esfera: EditalOpportunity['esfera'];
  uf: string;
  regiao: BrazilianMacroRegion;
  municipio: string;
}

const MAPAS_SOURCES: MapasConfig[] = [
  {
    sourceName: 'Mapa da Cultura (MinC Nacional)',
    baseUrl: 'https://mapa.cultura.gov.br',
    esfera: 'Federal',
    uf: 'BR',
    regiao: 'Nacional',
    municipio: '',
  },
  {
    sourceName: 'Mapa Cultural do Ceará (SECULT-CE)',
    baseUrl: 'https://mapacultural.secult.ce.gov.br',
    esfera: 'Estadual',
    uf: 'CE',
    regiao: 'Nordeste',
    municipio: '',
  },
  {
    sourceName: 'Mapa Cultural de Pernambuco (SECULT-PE)',
    baseUrl: 'https://www.mapacultural.pe.gov.br',
    esfera: 'Estadual',
    uf: 'PE',
    regiao: 'Nordeste',
    municipio: '',
  },
  {
    sourceName: 'Mapa Cultural da Bahia (SECULT-BA)',
    baseUrl: 'https://mapacultural.ba.gov.br',
    esfera: 'Estadual',
    uf: 'BA',
    regiao: 'Nordeste',
    municipio: '',
  },
  {
    sourceName: 'Mapa Cultural de Natal (FUNCARTE/RN)',
    baseUrl: 'https://mapacultural.natal.rn.gov.br',
    esfera: 'Municipal',
    uf: 'RN',
    regiao: 'Nordeste',
    municipio: 'Natal',
  },
  {
    sourceName: 'Pró-Cultura RS (SEDAC-RS)',
    baseUrl: 'https://cultura.rs.gov.br',
    esfera: 'Estadual',
    uf: 'RS',
    regiao: 'Sul',
    municipio: '',
  },
  {
    sourceName: 'SP Cultura (SMC São Paulo)',
    baseUrl: 'https://spcultura.prefeitura.sp.gov.br',
    esfera: 'Municipal',
    uf: 'SP',
    regiao: 'Sudeste',
    municipio: 'São Paulo',
  },
];

async function harvestMapasCulturais(cfg: MapasConfig): Promise<{
  items: EditalOpportunity[];
  log: HarvestLog;
}> {
  const startedAt = Date.now();
  const endpoint = `${cfg.baseUrl}/api/opportunity/find?@select=id,name,shortDescription,registrationFrom,registrationTo,singleUrl,type,siteUrl,owner.name&@limit=18&@order=id%20DESC`;
  try {
    const res = await fetchWithTimeout(endpoint, 9000, 'application/json');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const rawList = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(rawList)) {
      throw new Error('Resposta inesperada da API Mapas Culturais.');
    }

    const nowIso = new Date().toISOString();
    const items: EditalOpportunity[] = [];

    for (const row of rawList) {
      const title = cleanText(String(row.name || ''));
      if (!title || title.length < 5) continue;

      const desc = cleanText(String(row.shortDescription || ''));
      const ownerObj = row.owner as { name?: string } | undefined;
      const orgao = cleanText(ownerObj?.name || cfg.sourceName);
      const regFrom = formatDateField(row.registrationFrom);
      const regTo = formatDateField(row.registrationTo);
      const singleUrl = cleanText(String(row.singleUrl || row.siteUrl || ''));
      const resolvedUrl =
        singleUrl && singleUrl.startsWith('http')
          ? singleUrl
          : `${cfg.baseUrl}/oportunidade/${row.id}/`;

      const inferredGeo = inferRegionAndUf(`${title} ${desc} ${orgao}`, cfg.uf, cfg.regiao);
      const categories = inferCategoriesFromText(`${title} ${desc}`);
      const acceptedTypes: EntityNatureType[] = [
        'OSC_ASSOCIACAO',
        'FUNDACAO_PRIVADA',
        'COLETIVO_CULTURAL',
        'EMPRESA_CULTURAL',
        'MEI',
        'PF',
      ];

      items.push({
        id: makeStableId('mapas', `${cfg.baseUrl}:${row.id}`),
        externalId: String(row.id),
        titulo: title,
        orgao,
        plataforma: cfg.sourceName,
        sourceName: cfg.sourceName,
        sourceMethod: 'API',
        esfera: cfg.esfera,
        regiao: inferredGeo.regiao,
        uf: inferredGeo.uf,
        municipio: cfg.municipio,
        categories,
        prazo: regTo ? (regFrom ? `${regFrom} a ${regTo}` : `Até ${regTo}`) : 'Consultar edital oficial',
        publishedAt: regFrom || nowIso.slice(0, 10),
        teto: 200000,
        contrapartidaMinPct: 0,
        minAnosCnpj: 0,
        acceptedEntityTypes: acceptedTypes,
        normativa: 'Lei 14.399/2022 (PNAB) / Fomento Cultural Mapas Culturais',
        resumo: desc || `Oportunidade cultural publicada na plataforma ${cfg.sourceName}.`,
        url: resolvedUrl,
        fetchedAt: nowIso,
      });
    }

    return {
      items,
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName: cfg.sourceName,
        method: 'API',
        url: endpoint,
        status: 'ok',
        itemsFound: items.length,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        timestamp: nowIso,
      },
    };
  } catch (err) {
    return {
      items: [],
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName: cfg.sourceName,
        method: 'API',
        url: endpoint,
        status: 'error',
        itemsFound: 0,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Falha na consulta',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

async function harvestQueridoDiario(): Promise<{
  items: EditalOpportunity[];
  log: HarvestLog;
}> {
  const startedAt = Date.now();
  const sourceName = 'Querido Diário (Diários Oficiais Municipais)';
  const endpoint =
    'https://queridodiario.ok.org.br/api/gazettes?querystring=' +
    encodeURIComponent('"edital" cultura fomento') +
    '&size=15&excerpt_size=360&sort_by=descending_date';

  try {
    const res = await fetchWithTimeout(endpoint, 10000, 'application/json');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const payload = (await res.json()) as {
      gazettes?: Array<{
        territory_id?: string;
        territory_name?: string;
        state_code?: string;
        date?: string;
        url?: string;
        excerpts?: string[];
      }>;
    };

    const gazettes = Array.isArray(payload.gazettes) ? payload.gazettes : [];
    const nowIso = new Date().toISOString();
    const items: EditalOpportunity[] = [];

    for (const gz of gazettes) {
      const city = cleanText(gz.territory_name || 'Município');
      const uf = cleanText(gz.state_code || '').toUpperCase();
      const regiao = UF_TO_REGION[uf] || 'Nacional';
      const rawExcerpt = cleanText((gz.excerpts && gz.excerpts[0]) || '').replace(/<\/?[^>]+(>|$)/g, '');
      const dateStr = cleanText(gz.date || nowIso.slice(0, 10));
      const url = cleanText(gz.url || 'https://queridodiario.ok.org.br');
      if (!url.startsWith('http')) continue;

      const titleSnippet = rawExcerpt.slice(0, 95).replace(/\s+\S*$/, '');
      const title = `Diário Oficial ${city}/${uf}: ${titleSnippet || 'Publicação de Edital Cultural'}`;

      items.push({
        id: makeStableId('qd', `${gz.territory_id}:${dateStr}:${url}`),
        externalId: `${gz.territory_id}-${dateStr}`,
        titulo: title,
        orgao: `Prefeitura Municipal de ${city}/${uf}`,
        plataforma: 'Querido Diário / Diário Oficial',
        sourceName,
        sourceMethod: 'API',
        esfera: 'Municipal',
        regiao,
        uf: uf || 'BR',
        municipio: city,
        categories: inferCategoriesFromText(`${title} ${rawExcerpt}`),
        prazo: `Publicado em ${dateStr} (verificar prazo no PDF)`,
        publishedAt: dateStr,
        teto: 180000,
        contrapartidaMinPct: 0,
        minAnosCnpj: 0,
        acceptedEntityTypes: [
          'OSC_ASSOCIACAO',
          'FUNDACAO_PRIVADA',
          'COLETIVO_CULTURAL',
          'EMPRESA_CULTURAL',
          'MEI',
          'PF',
        ],
        normativa: 'Diário Oficial Municipal (Publicação Legal)',
        resumo: rawExcerpt || `Publicação oficial localizada no Diário Oficial de ${city}/${uf}.`,
        url,
        fetchedAt: nowIso,
      });
    }

    return {
      items,
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName,
        method: 'API',
        url: endpoint,
        status: 'ok',
        itemsFound: items.length,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        timestamp: nowIso,
      },
    };
  } catch (err) {
    return {
      items: [],
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName,
        method: 'API',
        url: endpoint,
        status: 'error',
        itemsFound: 0,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Falha na API Querido Diário',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

async function harvestPncpApi(): Promise<{
  items: EditalOpportunity[];
  log: HarvestLog;
}> {
  const startedAt = Date.now();
  const sourceName = 'PNCP (Portal Nacional de Contratações Públicas)';
  const now = new Date();
  const past = new Date(now.getTime() - 21 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  // Modalidade 12 = Credenciamento / Chamamento; fallback 8 = Dispensa
  const endpoint = `https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao?dataInicial=${fmt(past)}&dataFinal=${fmt(now)}&codigoModalidadeContratacao=12&tamanhoPagina=30&pagina=1`;

  try {
    const res = await fetchWithTimeout(endpoint, 10000, 'application/json');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const payload = (await res.json()) as {
      data?: Array<{
        numeroControlePNCP?: string;
        objetoCompra?: string;
        valorTotalEstimado?: number;
        dataPublicacaoPncp?: string;
        dataEncerramentoProposta?: string;
        orgaoEntidade?: { razaoSocial?: string; esferaId?: string; cnpj?: string };
        unidadeOrgao?: { ufSigla?: string; municipioNome?: string };
        anoCompra?: number;
        sequencialCompra?: number;
      }>;
    };

    const rows = Array.isArray(payload.data) ? payload.data : [];
    const nowIso = new Date().toISOString();
    const culturalRegex =
      /(cultura|artist|teatro|music|livro|leitura|patrimoni|oficina|festival|audiovisual|espetacul|museu|bibliotec|artesanat|fomento|turismo cultural|carnaval|sao joao|evento)/i;

    const items: EditalOpportunity[] = [];
    for (const row of rows) {
      const obj = cleanText(row.objetoCompra || '');
      if (!obj || !culturalRegex.test(obj)) continue;

      const uf = cleanText(row.unidadeOrgao?.ufSigla || 'BR').toUpperCase();
      const municipio = cleanText(row.unidadeOrgao?.municipioNome || '');
      const regiao = UF_TO_REGION[uf] || 'Nacional';
      const orgao = cleanText(row.orgaoEntidade?.razaoSocial || 'Órgão Público');
      const esferaId = row.orgaoEntidade?.esferaId;
      const esfera: EditalOpportunity['esfera'] =
        esferaId === 'M' ? 'Municipal' : esferaId === 'E' ? 'Estadual' : 'Federal';

      const cnpj = row.orgaoEntidade?.cnpj || '';
      const ano = row.anoCompra || now.getFullYear();
      const seq = row.sequencialCompra || 1;
      const officialUrl =
        cnpj && seq
          ? `https://pncp.gov.br/app/editais/${cnpj}/${ano}/${seq}`
          : 'https://pncp.gov.br/app/editais';

      items.push({
        id: makeStableId('pncp', row.numeroControlePNCP || `${cnpj}-${ano}-${seq}`),
        externalId: row.numeroControlePNCP || `${cnpj}-${ano}-${seq}`,
        titulo: obj.length > 130 ? `${obj.slice(0, 127)}...` : obj,
        orgao,
        plataforma: 'PNCP — Portal Nacional de Contratações Públicas',
        sourceName,
        sourceMethod: 'API',
        esfera,
        regiao,
        uf,
        municipio,
        categories: inferCategoriesFromText(obj),
        prazo: row.dataEncerramentoProposta
          ? `Até ${row.dataEncerramentoProposta.slice(0, 10)}`
          : 'Consultar edital no PNCP',
        publishedAt: (row.dataPublicacaoPncp || nowIso).slice(0, 10),
        teto: Number(row.valorTotalEstimado || 0),
        contrapartidaMinPct: 0,
        minAnosCnpj: 1,
        acceptedEntityTypes: ['OSC_ASSOCIACAO', 'FUNDACAO_PRIVADA', 'EMPRESA_CULTURAL', 'MEI'],
        normativa: 'Lei nº 14.133/2021 • Credenciamento / Chamamento PNCP',
        resumo: obj,
        url: officialUrl,
        fetchedAt: nowIso,
      });
    }

    return {
      items,
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName,
        method: 'API',
        url: endpoint,
        status: 'ok',
        itemsFound: items.length,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        timestamp: nowIso,
      },
    };
  } catch (err) {
    return {
      items: [],
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName,
        method: 'API',
        url: endpoint,
        status: 'error',
        itemsFound: 0,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Falha na API PNCP',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

interface ScrapePortalTarget {
  sourceName: string;
  url: string;
  orgao: string;
  esfera: EditalOpportunity['esfera'];
  uf: string;
  regiao: BrazilianMacroRegion;
  municipio: string;
}

const DEFAULT_SCRAPE_TARGETS: ScrapePortalTarget[] = [
  {
    sourceName: 'Gov.br Ministério da Cultura — Editais',
    url: 'https://www.gov.br/cultura/pt-br/assuntos/editais',
    orgao: 'Ministério da Cultura (MinC)',
    esfera: 'Federal',
    uf: 'BR',
    regiao: 'Nacional',
    municipio: '',
  },
  {
    sourceName: 'Gov.br Funarte — Chamadas & Prêmios',
    url: 'https://www.gov.br/funarte/pt-br/editais-1',
    orgao: 'Fundação Nacional de Artes (Funarte)',
    esfera: 'Federal',
    uf: 'BR',
    regiao: 'Nacional',
    municipio: '',
  },
  {
    sourceName: 'Secult RN — Cultura Potiguar',
    url: 'https://www.cultura.rn.gov.br/',
    orgao: 'Secretaria de Estado da Cultura do RN',
    esfera: 'Estadual',
    uf: 'RN',
    regiao: 'Nordeste',
    municipio: '',
  },
  {
    sourceName: 'Prosas — Editais Culturais e Sociais',
    url: 'https://prosas.com.br/editais',
    orgao: 'Plataforma Prosas (Editais Públicos & Privados)',
    esfera: 'Privado/ESG',
    uf: 'BR',
    regiao: 'Nacional',
    municipio: '',
  },
];

export async function scrapeHtmlPortal(target: ScrapePortalTarget): Promise<{
  items: EditalOpportunity[];
  log: HarvestLog;
}> {
  const startedAt = Date.now();
  try {
    await validateSafePublicUrl(target.url);
    const res = await fetchWithTimeout(
      target.url,
      10000,
      'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    const html = await res.text();
    const limitedHtml = html.slice(0, 2_000_000);
    const $ = cheerio.load(limitedHtml);

    const nowIso = new Date().toISOString();
    const seenUrls = new Set<string>();
    const items: EditalOpportunity[] = [];

    const editalLinkRegex =
      /(edital|chamada|chamamento|premio|prêmio|fomento|selecao|seleção|pnab|aldir blanc|paulo gustavo|rouanet|bolsa|ocupacao|ocupação|concurso|cultura)/i;
    const ignoreNavRegex =
      /^(saiba mais|leia mais|clique aqui|acessar|voltar|topo|menu|buscar|entrar|login|edital|editais)$/i;

    // 1. Extrai cards/artigos estruturados e links significativos
    $('article, .tileItem, .card, .item, .list-item, .conteudo a, main a, section a').each(
      (_, el) => {
        if (items.length >= 16) return;

        const $el = $(el);
        const $anchor = $el.is('a') ? $el : $el.find('a[href]').first();
        const rawHref = $anchor.attr('href');
        if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) {
          return;
        }

        let resolvedUrl: string;
        try {
          resolvedUrl = new URL(rawHref, target.url).toString();
        } catch {
          return;
        }
        if (!resolvedUrl.startsWith('http') || seenUrls.has(resolvedUrl)) return;

        const headingText = cleanText(
          $el.find('h1, h2, h3, h4, .titulo, .title, .summary').first().text()
        );
        const anchorText = cleanText($anchor.text());
        const title = headingText.length >= 12 ? headingText : anchorText;

        if (!title || title.length < 14 || title.length > 220 || ignoreNavRegex.test(title)) {
          return;
        }

        const contextText = cleanText($el.text());
        if (!editalLinkRegex.test(`${title} ${resolvedUrl} ${contextText}`)) {
          return;
        }

        seenUrls.add(resolvedUrl);

        const summary =
          contextText.length > title.length + 10
            ? contextText.replace(title, '').trim().slice(0, 280)
            : `Oportunidade extraída em tempo real de ${target.sourceName}.`;

        const geo = inferRegionAndUf(`${title} ${summary}`, target.uf, target.regiao);
        const categories = inferCategoriesFromText(`${title} ${summary}`);

        // Extrai possível data no formato DD/MM/AAAA
        const dateMatch = contextText.match(/\b(\d{2}\/\d{2}\/\d{4})\b/);

        items.push({
          id: makeStableId('scrape', resolvedUrl),
          externalId: resolvedUrl,
          titulo: title,
          orgao: target.orgao,
          plataforma: target.sourceName,
          sourceName: target.sourceName,
          sourceMethod: 'SCRAPER',
          esfera: target.esfera,
          regiao: geo.regiao,
          uf: geo.uf,
          municipio: target.municipio,
          categories,
          prazo: dateMatch ? `Ref. ${dateMatch[1]} (ver edital)` : 'Consultar página oficial',
          publishedAt: nowIso.slice(0, 10),
          teto: 0,
          contrapartidaMinPct: 0,
          minAnosCnpj: 0,
          acceptedEntityTypes: [
            'OSC_ASSOCIACAO',
            'FUNDACAO_PRIVADA',
            'COLETIVO_CULTURAL',
            'EMPRESA_CULTURAL',
            'MEI',
            'PF',
          ],
          normativa: 'Extração Direta via Web Scraping HTML (Cheerio)',
          resumo: summary,
          url: resolvedUrl,
          fetchedAt: nowIso,
        });
      }
    );

    return {
      items,
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName: target.sourceName,
        method: 'SCRAPER',
        url: target.url,
        status: 'ok',
        itemsFound: items.length,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        timestamp: nowIso,
      },
    };
  } catch (err) {
    return {
      items: [],
      log: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceName: target.sourceName,
        method: 'SCRAPER',
        url: target.url,
        status: 'error',
        itemsFound: 0,
        newItemsAdded: 0,
        durationMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Falha no scraping HTML',
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function runFullHarvest(existingIds: Set<string>): Promise<{
  harvested: EditalOpportunity[];
  newEditais: EditalOpportunity[];
  logs: HarvestLog[];
}> {
  const tasks = [
    ...MAPAS_SOURCES.map((cfg) => harvestMapasCulturais(cfg)),
    harvestQueridoDiario(),
    harvestPncpApi(),
    ...DEFAULT_SCRAPE_TARGETS.map((tgt) => scrapeHtmlPortal(tgt)),
  ];

  const results = await Promise.all(tasks);
  const byId = new Map<string, EditalOpportunity>();
  const logs: HarvestLog[] = [];

  for (const result of results) {
    let addedForSource = 0;
    for (const item of result.items) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
        if (!existingIds.has(item.id)) {
          addedForSource++;
        }
      }
    }
    result.log.newItemsAdded = addedForSource;
    logs.push(result.log);
  }

  const harvested = Array.from(byId.values());
  const newEditais = harvested.filter((e) => !existingIds.has(e.id));

  return { harvested, newEditais, logs };
}
