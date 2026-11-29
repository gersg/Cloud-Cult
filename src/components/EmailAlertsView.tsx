import React, { useState } from 'react';
import type { CulturalEntity, EmailNotificationLog } from '../shared/types';

interface Props {
  entity: CulturalEntity;
  notifications: EmailNotificationLog[];
  smtpConfigured: boolean;
  onSendTestNotification: (entityId: string) => Promise<EmailNotificationLog>;
  onUpdateAlertSettings: (
    entityId: string,
    updates: Partial<CulturalEntity>
  ) => Promise<void>;
}

export const EmailAlertsView: React.FC<Props> = ({
  entity,
  notifications,
  smtpConfigured,
  onSendTestNotification,
  onUpdateAlertSettings,
}) => {
  const [sending, setSending] = useState(false);
  const [emailInput, setEmailInput] = useState(entity.repEmail);
  const [thresholdInput, setThresholdInput] = useState(entity.minMatchScore);
  const [enabledInput, setEnabledInput] = useState(entity.notificationsEnabled);
  const [feedback, setFeedback] = useState<string | null>(null);

  React.useEffect(() => {
    setEmailInput(entity.repEmail);
    setThresholdInput(entity.minMatchScore);
    setEnabledInput(entity.notificationsEnabled);
  }, [entity.id, entity.repEmail, entity.minMatchScore, entity.notificationsEnabled]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    await onUpdateAlertSettings(entity.id, {
      repEmail: emailInput.trim(),
      minMatchScore: thresholdInput,
      notificationsEnabled: enabledInput,
    });
    setFeedback('Preferências de notificação salvas. Novos editais compatíveis serão enviados automaticamente.');
  };

  const handleTestDispatch = async () => {
    setSending(true);
    setFeedback(null);
    try {
      const log = await onSendTestNotification(entity.id);
      if (log.status === 'sent') {
        setFeedback(
          `E-mail real enviado para ${log.recipientEmail} (${log.matchedCount} oportunidade(s)).`
        );
      } else {
        setFeedback(`Falha no envio: ${log.error || 'Erro desconhecido'}`);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao disparar notificação.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Configuração de Alertas Automáticos */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              Transporte SMTP:{' '}
              {smtpConfigured
                ? 'Servidor SMTP Dedicado Configurado (.env)'
                : 'Relay SMTP Ethereal Ativo (envio SMTP real com visualização)'}
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Notificações Automáticas por E-mail
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Sempre que uma nova coleta via APIs públicas ou Web Scraping identificar um edital compatível com as categorias e a região da entidade, o sistema envia um resumo automático por e-mail sem duplicar alertas anteriores.
            </p>
          </div>

          <button
            type="button"
            onClick={handleTestDispatch}
            disabled={sending}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {sending ? 'Enviando E-mail...' : 'Disparar Alerta de Match Agora'}
          </button>
        </div>

        <form
          onSubmit={handleSaveSettings}
          className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-slate-100 items-end"
        >
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              E-mail Destinatário ({entity.fantasia || entity.razao})
            </label>
            <input
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Match Mínimo ({thresholdInput}%)
            </label>
            <input
              type="range"
              min={45}
              max={95}
              step={5}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <div className="md:col-span-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={enabledInput}
                onChange={(e) => setEnabledInput(e.target.checked)}
                className="rounded text-blue-700"
              />
              <span>Envio automático ativo</span>
            </label>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Salvar Regra
            </button>
          </div>
        </form>

        {feedback && (
          <div className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
            {feedback}
          </div>
        )}
      </div>

      {/* Histórico Real de Disparos */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Histórico de E-mails Enviados ({notifications.length})
          </h3>
          <p className="text-xs text-slate-500">
            Registro auditável de notificações automáticas e manuais disparadas pelo servidor SMTP.
          </p>
        </div>

        {notifications.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Nenhum e-mail enviado ainda. Clique em "Disparar Alerta de Match Agora" ou execute uma nova coleta de editais.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {notifications.map((n) => (
              <div key={n.id} className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    <span
                      className={`font-semibold ${
                        n.status === 'sent' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {n.status === 'sent' ? 'Enviado' : 'Falhou'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{n.recipientEmail}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(n.sentAt).toLocaleString('pt-BR')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono uppercase">{n.transportMode}</span>
                  </div>

                  <div className="text-sm font-bold text-slate-900">{n.subject}</div>

                  <ul className="text-xs text-slate-600 space-y-0.5 pt-1">
                    {n.matchedTitles.map((t, i) => (
                      <li key={i}>• {t}</li>
                    ))}
                  </ul>

                  {n.messageId && (
                    <div className="text-[11px] font-mono text-slate-400">
                      Message-ID: {n.messageId}
                    </div>
                  )}
                  {n.error && (
                    <div className="text-xs text-red-600">Erro: {n.error}</div>
                  )}
                </div>

                {n.previewUrl && n.previewUrl.startsWith('http') && (
                  <a
                    href={n.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 text-xs font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg whitespace-nowrap shrink-0"
                  >
                    Visualizar E-mail (SMTP)
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
