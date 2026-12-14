"use client";

import { useEffect, useRef, useState } from 'react';
import { CalendarClock, CheckCircle2, Eye, Save, ShieldCheck } from 'lucide-react';
import { ScheduleFields, SectionList, PreviewModal, type ContentKey } from './notification-settings-ui';
import { apiClient } from './services/auth.service';
import type { SessionInfo } from './services/api-client';
import { DEFAULT_EMAIL_PREFERENCES, type EmailPreferences } from '../shared/email-preferences';
import './notifications-prototypes.css';
import './notifications-full-screens.css';
import './email-notification-settings.css';

export function EmailNotificationSettings({ session }: { session: SessionInfo }) {
  const [preferences, setPreferences] = useState<EmailPreferences>(DEFAULT_EMAIL_PREFERENCES);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const [reload, setReload] = useState(0);
  const savingRef = useRef(false);
  const canCharges = session.permissoes.includes('cobrancas:ler');
  const canDue = canCharges || session.permissoes.includes('negociacoes:ler');
  const canReceipts = session.permissoes.includes('recebimentos:ler');
  const canPayables = session.permissoes.includes('despesas:ler');
  const canContracts = session.permissoes.includes('contratos:ler');
  const isMaster = session.usuario.perfilCodigo === 'master';
  const permitted = { dueSoon: canDue || canPayables, overdue: canDue || canPayables, newCharges: canCharges, receipts: canReceipts, payables: canPayables, contractExpirations: canContracts };
  const visibleContent = Object.fromEntries(Object.entries(preferences.content).map(([key, value]) => [key, value && permitted[key as ContentKey]])) as EmailPreferences['content'];
  const count = Object.values(visibleContent).filter(Boolean).length;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    const controller = new AbortController();
    apiClient.request<EmailPreferences>('/email/preferences', { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) { setPreferences(value); setDirty(false); setReady(true); }
    }).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Não foi possível carregar as preferências.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [session.usuario.id, reload]);
  const edit = (next: EmailPreferences) => { setPreferences(next); setDirty(true); setSaved(false); setError(''); };
  const save = async () => {
    if (savingRef.current) return;
    if (!preferences.time) { setError('Escolha o horário de envio.'); return; }
    savingRef.current = true; setSaving(true); setError('');
    try {
      const updated = await apiClient.request<EmailPreferences>('/email/preferences', { method: 'PUT', body: JSON.stringify(preferences) });
      setPreferences(updated); setDirty(false); setSaved(true);
    } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível salvar. Tente novamente.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const actions = <div className="nf-actions"><button type="button" className="np-button np-button-secondary" onClick={() => setPreview(true)} disabled={!ready}><Eye /> Pré-visualizar e-mail</button><button type="button" className="np-button np-button-primary" onClick={() => void save()} disabled={!ready || saving || !dirty} aria-busy={saving}><Save />{saving ? 'Salvando…' : 'Salvar preferências'}</button></div>;
  return <section className="np-prototype-page np-full-page email-settings-page" aria-label="Configurações de notificações por e-mail">
    <div className="nf-shell-wide">
      <header className="nf-page-heading"><div><span className="np-eyebrow">SUA ROTINA FINANCEIRA</span><h1>Notificações por e-mail</h1><p>As informações certas, reunidas no seu resumo diário.</p></div>{actions}</header>
      <nav className="nf-local-tabs" aria-label="Seções das configurações"><a href="#email-schedule">Entrega diária</a><a href="#email-content">Conteúdo do resumo</a><button onClick={() => setPreview(true)} disabled={!ready}>Prévia do e-mail <Eye /></button></nav>
      {error && <div className="nf-error" role="alert">{error}{loading ? null : <button className="nf-text-button" onClick={() => { setLoading(true); setReady(false); setError(''); setReload(value => value + 1); }}>Recarregar preferências</button>}</div>}
      {!ready ? <p role="status" className="email-settings-loading">{loading ? 'Carregando suas preferências…' : 'Recarregue as preferências para editar.'}</p> : <fieldset disabled={saving} className="email-settings-fields">
        <section id="email-schedule" className="nf-wide-section"><div className="nf-wide-intro"><span className="np-eyebrow">ENTREGA</span><h2>Seu dia começa <br />bem informado.</h2><p>Configure uma vez e ajuste sempre que precisar.</p><span className="nf-daily-chip"><CalendarClock /> Um e-mail por dia</span></div><div className="nf-delivery"><div className="nf-section-title"><div><h3>Quando você quer receber?</h3><p>Um único resumo por dia, no horário local escolhido.</p></div></div><ScheduleFields time={preferences.time} timezone={preferences.timezone} setTime={time => edit({ ...preferences, time })} setTimezone={timezone => edit({ ...preferences, timezone: timezone as EmailPreferences['timezone'] })} />{isMaster ? <label className="nf-recipient nf-recipient-edit"><ShieldCheck /><span><strong>Endereço que receberá os avisos</strong><small>Configuração exclusiva do administrador.</small></span><input type="email" required maxLength={254} value={preferences.destinatarioEmail ?? session.usuario.email} onChange={event => edit({ ...preferences, destinatarioEmail: event.target.value })} aria-label="E-mail de destino dos avisos" /></label> : <div className="nf-recipient"><ShieldCheck /><span><strong>Destinatário interno</strong><small>{session.usuario.nome} · {session.usuario.email}</small></span><span className="nf-only-internal">Somente você</span></div>}</div></section>
        <section id="email-content" className="nf-wide-section nf-wide-content"><div className="nf-wide-intro"><span className="np-eyebrow">CONTEÚDO</span><h2>Você escolhe <br />o que acompanhar.</h2><p>Os assuntos selecionados formam um único e-mail.</p><span className="nf-count">{count} assuntos selecionados</span></div><div className="nf-contents"><SectionList content={visibleContent} toggle={key => { if (permitted[key]) edit({ ...preferences, content: { ...preferences.content, [key]: !preferences.content[key] } }); }} variant="flat" allowed={permitted} /><p className="email-settings-help">{count === 0 ? 'Todos os assuntos estão desativados. Nenhum resumo será enviado.' : 'Nos dias sem informações para os assuntos selecionados, nenhum e-mail será enviado.'}</p></div></section>
      </fieldset>}
      <footer className="nf-wide-footer"><span className="nf-status" role="status">{saved ? <><CheckCircle2 /> Preferências salvas</> : dirty ? 'Alterações não salvas' : 'Resumo diário · uso interno'}</span><span><ShieldCheck /> Exclusivo para uso interno</span>{actions}</footer>
    </div>
    {preview && <PreviewModal content={visibleContent} time={preferences.time} timezone={preferences.timezone} user={{ ...session.usuario, email: preferences.destinatarioEmail || session.usuario.email }} onClose={() => setPreview(false)} />}
  </section>;
}

