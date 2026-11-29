import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  UF_TO_REGION,
  type CulturalEntity,
  type DossierState,
  type EditalOpportunity,
  type EmailNotificationLog,
} from './src/shared/types.ts';
import { createDefaultSicafDocs, readDb, writeDb } from './server/db.ts';
import {
  runFullHarvest,
  scrapeHtmlPortal,
  validateSafePublicUrl,
} from './server/services/editalHarvester.ts';
import { computeMatch } from './server/services/matchEngine.ts';
import { dispatchMatchNotificationForEntity } from './server/services/emailNotifier.ts';

const PORT = 3000;
const AUTO_HARVEST_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 horas

let isHarvesting = false;

async function notifyAllEntitiesForMatches(): Promise<EmailNotificationLog[]> {
  const db = readDb();
  const notifiedSet = new Set(db.notifiedPairs);
  const newLogs: EmailNotificationLog[] = [];

  for (const entity of db.entities) {
    if (!entity.notificationsEnabled) continue;
    const log = await dispatchMatchNotificationForEntity(
      entity,
      db.editais,
      notifiedSet,
      { forceSendTop: false }
    );
    if (log) {
      newLogs.push(log);
    }
  }

  if (newLogs.length > 0) {
    db.notifications = [...newLogs, ...db.notifications].slice(0, 100);
    db.notifiedPairs = Array.from(notifiedSet);
    writeDb(db);
  }

  return newLogs;
}

async function executeHarvestAndNotify(): Promise<{
  totalEditais: number;
  newCount: number;
  logs: ReturnType<typeof readDb>['harvestLogs'];
  notificationsSent: EmailNotificationLog[];
}> {
  if (isHarvesting) {
    const current = readDb();
    return {
      totalEditais: current.editais.length,
      newCount: 0,
      logs: current.harvestLogs.slice(0, 15),
      notificationsSent: [],
    };
  }

  isHarvesting = true;
  try {
    const db = readDb();
    const existingMap = new Map<string, EditalOpportunity>(
      db.editais.map((e) => [e.id, e])
    );
    const existingIds = new Set(existingMap.keys());

    const { harvested, newEditais, logs } = await runFullHarvest(existingIds);

    for (const item of harvested) {
      existingMap.set(item.id, item);
    }

    const mergedEditais = Array.from(existingMap.values()).sort((a, b) =>
      b.fetchedAt.localeCompare(a.fetchedAt)
    );

    db.editais = mergedEditais.slice(0, 300);
    db.harvestLogs = [...logs, ...db.harvestLogs].slice(0, 80);
    db.lastAutoHarvestAt = new Date().toISOString();
    writeDb(db);

    const notificationsSent = await notifyAllEntitiesForMatches();

    return {
      totalEditais: db.editais.length,
      newCount: newEditais.length,
      logs,
      notificationsSent,
    };
  } finally {
    isHarvesting = false;
  }
}

function sanitizeEntityPayload(
  body: Record<string, unknown>,
  existing?: CulturalEntity
): CulturalEntity {
  const defaults = createDefaultSicafDocs();
  const ufRaw = String(body.uf ?? existing?.uf ?? 'RN').toUpperCase().trim();
  const uf = UF_TO_REGION[ufRaw] ? ufRaw : 'RN';
  const regiao = UF_TO_REGION[uf] || 'Nordeste';
  const nowIso = new Date().toISOString();

  const categories = Array.isArray(body.categories)
    ? body.categories.map((c) => String(c).trim()).filter(Boolean)
    : existing?.categories || [];

  return {
    id: existing?.id || `ent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    razao: String(body.razao ?? existing?.razao ?? '').trim(),
    fantasia: String(body.fantasia ?? existing?.fantasia ?? '').trim(),
    cnpj: String(body.cnpj ?? existing?.cnpj ?? '').trim(),
    fundacao: String(body.fundacao ?? existing?.fundacao ?? '').trim(),
    natureza: (body.natureza ?? existing?.natureza ?? 'OSC_ASSOCIACAO') as CulturalEntity['natureza'],
    cnae: String(body.cnae ?? existing?.cnae ?? '').trim(),
    cim: String(body.cim ?? existing?.cim ?? '').trim(),
    endereco: String(body.endereco ?? existing?.endereco ?? '').trim(),
    municipio: String(body.municipio ?? existing?.municipio ?? '').trim(),
    uf,
    regiao,
    categories,
    mapaCultural: String(body.mapaCultural ?? existing?.mapaCultural ?? '').trim(),
    transferegov: String(body.transferegov ?? existing?.transferegov ?? '').trim(),
    banco: String(body.banco ?? existing?.banco ?? '').trim(),
    repNome: String(body.repNome ?? existing?.repNome ?? '').trim(),
    repCpf: String(body.repCpf ?? existing?.repCpf ?? '').trim(),
    repRg: String(body.repRg ?? existing?.repRg ?? '').trim(),
    repCargo: String(body.repCargo ?? existing?.repCargo ?? '').trim(),
    repMandatoInicio: String(body.repMandatoInicio ?? existing?.repMandatoInicio ?? '').trim(),
    repMandatoFim: String(body.repMandatoFim ?? existing?.repMandatoFim ?? '').trim(),
    repTelefone: String(body.repTelefone ?? existing?.repTelefone ?? '').trim(),
    repEmail: String(body.repEmail ?? existing?.repEmail ?? '').trim(),
    portfolio: String(body.portfolio ?? existing?.portfolio ?? '').trim(),
    naoImpedimento: Boolean(body.naoImpedimento ?? existing?.naoImpedimento ?? false),
    notificationsEnabled: Boolean(
      body.notificationsEnabled ?? existing?.notificationsEnabled ?? true
    ),
    minMatchScore: Math.max(
      40,
      Math.min(100, Number(body.minMatchScore ?? existing?.minMatchScore ?? 70) || 70)
    ),
    docsJuridica: Array.isArray(body.docsJuridica)
      ? (body.docsJuridica as CulturalEntity['docsJuridica'])
      : existing?.docsJuridica || defaults.docsJuridica,
    docsFiscal: Array.isArray(body.docsFiscal)
      ? (body.docsFiscal as CulturalEntity['docsFiscal'])
      : existing?.docsFiscal || defaults.docsFiscal,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    const db = readDb();
    res.json({
      ok: true,
      entitiesCount: db.entities.length,
      editaisCount: db.editais.length,
      isHarvesting,
      lastAutoHarvestAt: db.lastAutoHarvestAt,
    });
  });

  app.get('/api/bootstrap', (_req, res) => {
    const db = readDb();
    res.json({
      entities: db.entities,
      editais: db.editais,
      harvestLogs: db.harvestLogs,
      notifications: db.notifications,
      dossierStates: db.dossierStates,
      lastAutoHarvestAt: db.lastAutoHarvestAt,
      isHarvesting,
      smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
    });
  });

  app.post('/api/entities', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const razao = String(body.razao || '').trim();
      const repEmail = String(body.repEmail || '').trim();
      const municipio = String(body.municipio || '').trim();
      const categories = Array.isArray(body.categories) ? body.categories : [];

      if (!razao || !repEmail || !municipio || categories.length === 0) {
        res.status(400).json({
          error:
            'Preencha Razão Social/Nome, E-mail para alertas, Município/UF e pelo menos 1 Categoria Cultural.',
        });
        return;
      }

      const entity = sanitizeEntityPayload(body);
      const db = readDb();
      db.entities.unshift(entity);
      writeDb(db);

      // Avalia imediatamente editais já coletados e dispara notificação se houver match compatível
      const notifiedSet = new Set(db.notifiedPairs);
      let notificationLog: EmailNotificationLog | null = null;
      if (entity.notificationsEnabled && db.editais.length > 0) {
        notificationLog = await dispatchMatchNotificationForEntity(
          entity,
          db.editais,
          notifiedSet,
          { forceSendTop: false }
        );
        if (notificationLog) {
          db.notifications = [notificationLog, ...db.notifications].slice(0, 100);
          db.notifiedPairs = Array.from(notifiedSet);
          writeDb(db);
        }
      }

      res.status(201).json({ entity, notificationLog });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao cadastrar entidade cultural.',
      });
    }
  });

  app.put('/api/entities/:id', async (req, res) => {
    try {
      const db = readDb();
      const idx = db.entities.findIndex((e) => e.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Entidade cultural não encontrada.' });
        return;
      }

      const updated = sanitizeEntityPayload(req.body as Record<string, unknown>, db.entities[idx]);
      db.entities[idx] = updated;
      writeDb(db);

      const notifiedSet = new Set(db.notifiedPairs);
      let notificationLog: EmailNotificationLog | null = null;
      if (updated.notificationsEnabled && db.editais.length > 0) {
        notificationLog = await dispatchMatchNotificationForEntity(
          updated,
          db.editais,
          notifiedSet,
          { forceSendTop: false }
        );
        if (notificationLog) {
          db.notifications = [notificationLog, ...db.notifications].slice(0, 100);
          db.notifiedPairs = Array.from(notifiedSet);
          writeDb(db);
        }
      }

      res.json({ entity: updated, notificationLog });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao atualizar entidade cultural.',
      });
    }
  });

  app.delete('/api/entities/:id', (req, res) => {
    const db = readDb();
    const before = db.entities.length;
    db.entities = db.entities.filter((e) => e.id !== req.params.id);
    if (db.entities.length === before) {
      res.status(404).json({ error: 'Entidade não encontrada.' });
      return;
    }
    delete db.dossierStates[req.params.id];
    writeDb(db);
    res.json({ ok: true });
  });

  app.post('/api/editais/harvest', async (_req, res) => {
    try {
      const result = await executeHarvestAndNotify();
      const db = readDb();
      res.json({
        ...result,
        editais: db.editais,
        harvestLogs: db.harvestLogs,
        notifications: db.notifications,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao executar coleta em tempo real.',
      });
    }
  });

  app.post('/api/editais/scrape-url', async (req, res) => {
    try {
      const { url, sourceName, uf, municipio, esfera } = req.body as {
        url?: string;
        sourceName?: string;
        uf?: string;
        municipio?: string;
        esfera?: EditalOpportunity['esfera'];
      };

      if (!url || typeof url !== 'string') {
        res.status(400).json({ error: 'Informe uma URL válida para raspagem.' });
        return;
      }

      const parsedUrl = await validateSafePublicUrl(url);
      const cleanUf = (uf || 'BR').toUpperCase().trim();
      const targetRegiao = UF_TO_REGION[cleanUf] || 'Nacional';

      const { items, log } = await scrapeHtmlPortal({
        sourceName: (sourceName || parsedUrl.hostname).trim(),
        url: parsedUrl.toString(),
        orgao: (sourceName || parsedUrl.hostname).trim(),
        esfera: esfera || (municipio ? 'Municipal' : cleanUf !== 'BR' ? 'Estadual' : 'Federal'),
        uf: cleanUf,
        regiao: targetRegiao,
        municipio: (municipio || '').trim(),
      });

      const db = readDb();
      const existingMap = new Map(db.editais.map((e) => [e.id, e]));
      let added = 0;
      for (const item of items) {
        if (!existingMap.has(item.id)) added++;
        existingMap.set(item.id, item);
      }
      log.newItemsAdded = added;

      db.editais = Array.from(existingMap.values()).sort((a, b) =>
        b.fetchedAt.localeCompare(a.fetchedAt)
      );
      db.harvestLogs = [log, ...db.harvestLogs].slice(0, 80);
      writeDb(db);

      const notificationsSent = await notifyAllEntitiesForMatches();
      const latestDb = readDb();

      res.json({
        log,
        itemsExtracted: items.length,
        newItemsAdded: added,
        editais: latestDb.editais,
        harvestLogs: latestDb.harvestLogs,
        notifications: latestDb.notifications,
        notificationsSent,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao raspar o portal informado.',
      });
    }
  });

  app.get('/api/matches/:entityId', (req, res) => {
    const db = readDb();
    const entity = db.entities.find((e) => e.id === req.params.entityId);
    if (!entity) {
      res.status(404).json({ error: 'Entidade não encontrada.' });
      return;
    }
    const matches = db.editais
      .map((edital) => ({
        edital,
        match: computeMatch(entity, edital),
      }))
      .sort((a, b) => b.match.score - a.match.score);

    res.json({ entity, matches });
  });

  app.post('/api/notifications/test', async (req, res) => {
    try {
      const { entityId } = req.body as { entityId?: string };
      const db = readDb();
      const entity = db.entities.find((e) => e.id === entityId) || db.entities[0];
      if (!entity) {
        res.status(400).json({ error: 'Cadastre uma entidade cultural antes de disparar alertas.' });
        return;
      }

      const notifiedSet = new Set(db.notifiedPairs);
      // Envia com os melhores editais atuais mesmo se já notificados antes
      let log = await dispatchMatchNotificationForEntity(entity, db.editais, notifiedSet, {
        forceSendTop: true,
      });

      // Caso nenhum atinja o limiar exato no momento, usa top 3 com menor limiar apenas para validação de envio se solicitado
      if (!log && db.editais.length > 0) {
        const relaxedEntity = { ...entity, minMatchScore: 0 };
        log = await dispatchMatchNotificationForEntity(relaxedEntity, db.editais, notifiedSet, {
          forceSendTop: true,
        });
      }

      if (!log) {
        res.status(400).json({
          error: 'Ainda não há editais coletados para compor o e-mail. Execute uma busca em tempo real primeiro.',
        });
        return;
      }

      db.notifications = [log, ...db.notifications].slice(0, 100);
      db.notifiedPairs = Array.from(notifiedSet);
      writeDb(db);

      res.json({ log, notifications: db.notifications });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao enviar e-mail de alerta.',
      });
    }
  });

  app.put('/api/dossier/:entityId', (req, res) => {
    const db = readDb();
    const state = req.body as DossierState;
    db.dossierStates[req.params.entityId] = state;
    writeDb(db);
    res.json({ ok: true });
  });

  // Vite Dev Middleware ou Arquivos Estáticos em Produção
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Konnekti] Servidor rodando em http://0.0.0.0:${PORT}`);

    // Dispara coleta inicial em tempo real após boot se o banco estiver vazio
    const db = readDb();
    if (db.editais.length === 0) {
      setTimeout(() => {
        executeHarvestAndNotify().catch((err) =>
          console.error('[Konnekti] Erro na coleta inicial:', err)
        );
      }, 2000);
    }

    // Monitor automático periódico (6h) para novas oportunidades e alertas por e-mail
    setInterval(() => {
      executeHarvestAndNotify().catch((err) =>
        console.error('[Konnekti] Erro no monitor automático:', err)
      );
    }, AUTO_HARVEST_INTERVAL_MS);
  });
}

startServer().catch((err) => {
  console.error('[Konnekti] Falha ao iniciar servidor:', err);
  process.exit(1);
});
