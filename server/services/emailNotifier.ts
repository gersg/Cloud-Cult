import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type {
  CulturalEntity,
  EditalOpportunity,
  EmailNotificationLog,
  MatchResult,
} from '../../src/shared/types.ts';
import { computeMatch } from './matchEngine.ts';

interface MailTransportBundle {
  transporter: Transporter;
  mode: 'smtp' | 'ethereal';
  fromAddress: string;
}

let cachedBundle: MailTransportBundle | null = null;

async function getMailTransport(): Promise<MailTransportBundle> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (host && user && pass) {
    return {
      transporter: nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      }),
      mode: 'smtp',
      fromAddress: process.env.SMTP_FROM?.trim() || `"Konnekti Editais" <${user}>`,
    };
  }

  if (cachedBundle) {
    return cachedBundle;
  }

  const testAccount = await nodemailer.createTestAccount();
  const transporter = nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });

  cachedBundle = {
    transporter,
    mode: 'ethereal',
    fromAddress: `"Konnekti Editais" <${testAccount.user}>`,
  };
  return cachedBundle;
}

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailHtml(
  entity: CulturalEntity,
  matches: Array<{ edital: EditalOpportunity; match: MatchResult }>
): string {
  const rows = matches
    .map(({ edital, match }) => {
      const safeUrl = edital.url.startsWith('http') ? edital.url : '#';
      return `
      <tr>
        <td style="padding:16px;border-bottom:1px solid #e2e8f0;font-family:Arial,sans-serif;">
          <div style="font-size:12px;color:#1d4ed8;font-weight:bold;margin-bottom:4px;">
            Match ${match.score}% · ${escapeHtml(edital.esfera)} · ${escapeHtml(edital.uf)} (${escapeHtml(edital.regiao)})
          </div>
          <div style="font-size:15px;font-weight:bold;color:#0f172a;margin-bottom:6px;">
            ${escapeHtml(edital.titulo)}
          </div>
          <div style="font-size:12px;color:#475569;margin-bottom:6px;">
            <strong>Órgão/Fonte:</strong> ${escapeHtml(edital.orgao)} &nbsp;|&nbsp;
            <strong>Categorias:</strong> ${escapeHtml(edital.categories.join(', '))} &nbsp;|&nbsp;
            <strong>Prazo:</strong> ${escapeHtml(edital.prazo)}
          </div>
          <div style="font-size:12px;color:#334155;margin-bottom:10px;">
            ${escapeHtml(edital.resumo.slice(0, 220))}${edital.resumo.length > 220 ? '...' : ''}
          </div>
          <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer"
             style="display:inline-block;padding:8px 14px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:bold;">
            Acessar Edital Oficial
          </a>
        </td>
      </tr>`;
    })
    .join('');

  return `
  <div style="background:#f8fafc;padding:24px;font-family:Arial,sans-serif;">
    <table style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;border-collapse:collapse;">
      <tr>
        <td style="background:#0f172a;color:#ffffff;padding:20px 24px;">
          <div style="font-size:18px;font-weight:bold;">Konnekti — Alerta de Editais Compatíveis</div>
          <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">
            Entidade Cultural: ${escapeHtml(entity.razao)} (${escapeHtml(entity.municipio)}/${escapeHtml(entity.uf)})
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 24px;font-size:13px;color:#334155;border-bottom:1px solid #e2e8f0;">
          Identificamos <strong>${matches.length} oportunidade(s)</strong> compatível(is) com o seu perfil cultural
          (<strong>${escapeHtml(entity.categories.join(', '))}</strong>) e região geográfica (<strong>${escapeHtml(entity.regiao)} / ${escapeHtml(entity.uf)}</strong>),
          atingindo seu critério mínimo de <strong>${entity.minMatchScore}%</strong> de aderência.
        </td>
      </tr>
      ${rows}
      <tr>
        <td style="padding:16px 24px;font-size:11px;color:#64748b;background:#f8fafc;">
          Mensagem automática enviada pela plataforma Konnekti. Para ajustar frequência ou limiar de match, acesse o painel da sua entidade.
        </td>
      </tr>
    </table>
  </div>`;
}

export async function dispatchMatchNotificationForEntity(
  entity: CulturalEntity,
  editais: EditalOpportunity[],
  notifiedPairsSet: Set<string>,
  options: { forceSendTop?: boolean } = {}
): Promise<EmailNotificationLog | null> {
  if (!entity.repEmail || !entity.repEmail.includes('@')) {
    return null;
  }
  if (!options.forceSendTop && !entity.notificationsEnabled) {
    return null;
  }

  const scored = editais
    .map((edital) => ({ edital, match: computeMatch(entity, edital) }))
    .filter(({ match }) => match.score >= (entity.minMatchScore || 70))
    .sort((a, b) => b.match.score - a.match.score);

  const candidates = options.forceSendTop
    ? scored.slice(0, 6)
    : scored.filter(({ edital }) => !notifiedPairsSet.has(`${entity.id}::${edital.id}`)).slice(0, 10);

  if (candidates.length === 0) {
    return null;
  }

  const subject = options.forceSendTop
    ? `[Konnekti] Resumo de ${candidates.length} Edital(is) Compatível(is) — ${entity.fantasia || entity.razao}`
    : `[Konnekti] ${candidates.length} Nova(s) Oportunidade(s) Compatível(is) — ${entity.fantasia || entity.razao}`;

  const plainText = candidates
    .map(
      ({ edital, match }) =>
        `• [${match.score}%] ${edital.titulo} (${edital.uf}/${edital.regiao}) — ${edital.prazo}\n  Link: ${edital.url}`
    )
    .join('\n\n');

  try {
    const bundle = await getMailTransport();
    const info = await bundle.transporter.sendMail({
      from: bundle.fromAddress,
      to: entity.repEmail,
      subject,
      text: `Olá, ${entity.repNome}!\n\nEncontramos ${candidates.length} edital(is) compatível(is) com ${entity.razao}:\n\n${plainText}`,
      html: buildEmailHtml(entity, candidates),
    });

    const previewUrl =
      bundle.mode === 'ethereal' ? nodemailer.getTestMessageUrl(info) || undefined : undefined;

    for (const { edital } of candidates) {
      notifiedPairsSet.add(`${entity.id}::${edital.id}`);
    }

    return {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entityId: entity.id,
      entityName: entity.razao,
      recipientEmail: entity.repEmail,
      subject,
      matchedEditalIds: candidates.map((c) => c.edital.id),
      matchedTitles: candidates.map((c) => `${c.match.score}% · ${c.edital.titulo}`),
      matchedCount: candidates.length,
      status: 'sent',
      transportMode: bundle.mode,
      messageId: info.messageId,
      previewUrl,
      sentAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entityId: entity.id,
      entityName: entity.razao,
      recipientEmail: entity.repEmail,
      subject,
      matchedEditalIds: candidates.map((c) => c.edital.id),
      matchedTitles: candidates.map((c) => `${c.match.score}% · ${c.edital.titulo}`),
      matchedCount: candidates.length,
      status: 'failed',
      transportMode: process.env.SMTP_HOST ? 'smtp' : 'ethereal',
      error: err instanceof Error ? err.message : 'Falha ao enviar e-mail SMTP',
      sentAt: new Date().toISOString(),
    };
  }
}
