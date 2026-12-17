"use client";

import { useState } from 'react';
import { Monitor, Smartphone, Mail, Check } from 'lucide-react';
import { renderDailySummaryHtml } from '../../shared/daily-summary-template';
import data from '../email-design-sample.json';
import './preview.css';

export default function EmailDesignPreview() {
  const [device, setDevice] = useState('desktop');
  return <main className="ed-page"><header className="ed-header"><div><span className="ed-kicker">JCK / CHECKY · VISUAL APROVADO</span><h1>O seu resumo diário.</h1><p>Resumo financeiro completo, com todos os registros dos assuntos selecionados.</p></div><span className="ed-status"><Check size={14} /> Dados da base QA</span></header><div className="ed-toolbar"><div className="ed-toggle" aria-label="Formato da prévia"><button aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}><Monitor size={16} /> Desktop</button><button aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}><Smartphone size={16} /> Celular</button></div><span className="ed-complete">Visualização completa · todos os registros</span></div><div className="ed-stage"><aside className="ed-notes"><Mail size={22} /><h2>Clareza antes dos detalhes.</h2><p>Marinho na identidade, azul nas ações e coral nos valores vencidos.</p><ol><li>Valores principais em uma grade de duas colunas.</li><li>Próximos vencimentos e atrasos separados por prazo.</li><li>Saldo, vencimento e identificação em cada registro.</li><li>Acesso à plataforma no fechamento.</li></ol><p className="ed-note">Todos os registros são incluídos. Os totais e os detalhes permanecem juntos em cada grupo.</p><small>Este é o mesmo modelo usado nos envios e na prévia das configurações.</small></aside><section className={`ed-inbox ed-inbox-${device}`} aria-label="Simulação da mensagem"><header className="ed-mail-meta"><strong>Resumo financeiro de {data.data}</strong><span>JCK/Checky · Resumo financeiro</span><small>Para Augusto · exemplo com dados de teste</small></header><iframe title="Proposta de visual do e-mail" srcDoc={renderDailySummaryHtml(data)} sandbox="allow-popups allow-popups-to-escape-sandbox" /></section></div><footer className="ed-footer">Prévia no navegador. Modelo aprovado para os próximos envios; todos os registros estão incluídos.</footer></main>;
}
