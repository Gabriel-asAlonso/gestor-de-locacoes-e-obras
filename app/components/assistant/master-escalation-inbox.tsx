"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, CircleCheck, Clock3, LoaderCircle, Send, X } from 'lucide-react';
import { apiClient } from '../../services/auth.service';
import './assistant-widget.css';

type Escalation = {
  id:string; screen:string; question:string; summary:string|null; answer:string|null; status:'nova'|'em_andamento'|'resolvida';
  readAt:string|null; resolvedAt:string|null; createdAt:string; requesterName:string;
};
const REPLY_LIMIT=4000;
const formatDate=(value:string)=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(value));

export function MasterEscalationInbox() {
  const [count,setCount]=useState(0);
  const [open,setOpen]=useState(false);
  const [rows,setRows]=useState<Escalation[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [loading,setLoading]=useState(false);
  const [busyId,setBusyId]=useState<string|null>(null);
  const [reply,setReply]=useState('');
  const [error,setError]=useState('');
  const [announcement,setAnnouncement]=useState('');
  const previousCount=useRef<number|null>(null);
  const triggerRef=useRef<HTMLButtonElement>(null);
  const panelRef=useRef<HTMLElement>(null);
  const wasOpen=useRef(false);

  const refreshCount=useCallback(async()=>{
    try {
      const result=await apiClient.request<{count:number}>('/assistant/escalations/unread-count');
      setCount(result.count);
      if(previousCount.current!==null&&result.count>previousCount.current){
        const added=result.count-previousCount.current;
        setAnnouncement(`${added===1?'Nova solicitação de ajuda':'Novas solicitações de ajuda'} recebida${added===1?'':'s'} na conta Master.`);
        window.setTimeout(()=>setAnnouncement(''),6000);
      }
      previousCount.current=result.count;
    } catch { /* Falhas temporárias não devem interromper a operação do sistema. */ }
  },[]);

  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try {
      const result=await apiClient.request<{data:Escalation[]}>('/assistant/escalations');
      setRows(result.data);
      setSelected(current=>current&&!result.data.some(row=>row.id===current)?null:current);
    } catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível carregar os pedidos.');}
    finally{setLoading(false);}
  },[]);

  useEffect(()=>{
    const initialRefresh=window.setTimeout(()=>void refreshCount(),0);
    const interval=window.setInterval(()=>{if(document.visibilityState==='visible'){void refreshCount();if(open)void load();}},30_000);
    const onVisibility=()=>{if(document.visibilityState==='visible'){void refreshCount();if(open)void load();}};
    document.addEventListener('visibilitychange',onVisibility);
    return()=>{window.clearTimeout(initialRefresh);window.clearInterval(interval);document.removeEventListener('visibilitychange',onVisibility);};
  },[refreshCount,open,load]);
  useEffect(()=>{
    if(!open){if(wasOpen.current)triggerRef.current?.focus();wasOpen.current=false;return;}
    wasOpen.current=true;
    const frame=window.requestAnimationFrame(()=>panelRef.current?.querySelector<HTMLButtonElement>('header button')?.focus());
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();setOpen(false);setSelected(null);return;}
      if(event.key!=='Tab'||!panelRef.current)return;
      const focusable=Array.from(panelRef.current.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])'))
        .filter(element=>element.getClientRects().length>0);
      if(!focusable.length){event.preventDefault();panelRef.current.focus();return;}
      const first=focusable[0];const last=focusable[focusable.length-1];
      if(event.shiftKey&&(document.activeElement===first||!panelRef.current.contains(document.activeElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!panelRef.current.contains(document.activeElement))){event.preventDefault();first.focus();}
    };
    document.addEventListener('keydown',onKey);
    return()=>{window.cancelAnimationFrame(frame);document.removeEventListener('keydown',onKey);};
  },[open]);
  useEffect(()=>{
    if(!open)return;
    const initialLoad=window.setTimeout(()=>void load(),0);
    return()=>window.clearTimeout(initialLoad);
  },[open,load]);

  async function openRequest(row:Escalation){
    setSelected(current=>{if(current!==row.id)setReply('');return row.id;});
    if(row.readAt)return;
    setBusyId(row.id);
    try{
      const updated=await apiClient.request<Escalation>(`/assistant/escalations/${row.id}/read`,{method:'POST'});
      setRows(current=>current.map(item=>item.id===row.id?updated:item));
      await refreshCount();
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível marcar como lido.');}
    finally{setBusyId(null);}
  }

  async function changeStatus(row:Escalation,status:'em_andamento'|'resolvida'){
    setBusyId(row.id);setError('');
    try{
      const updated=await apiClient.request<Escalation>(`/assistant/escalations/${row.id}/status`,{method:'PATCH',body:JSON.stringify({status})});
      setRows(current=>current.map(item=>item.id===row.id?updated:item));
      await refreshCount();
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível atualizar o pedido.');}
    finally{setBusyId(null);}
  }

  async function sendReply(row:Escalation){
    const resposta=reply.trim();
    if(!resposta||busyId===row.id)return;
    setBusyId(row.id);setError('');
    try{
      const updated=await apiClient.request<Escalation>(`/assistant/escalations/${row.id}/reply`,{method:'POST',body:JSON.stringify({resposta})});
      setRows(current=>current.map(item=>item.id===row.id?updated:item));
      setReply('');
      await refreshCount();
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível enviar a resposta.');}
    finally{setBusyId(null);}
  }

  return <>
    <button ref={triggerRef} type="button" className="master-escalation-trigger" onClick={()=>setOpen(true)} aria-haspopup="dialog" aria-controls="master-escalation-dialog" aria-expanded={open} aria-label={count?`Pedidos de ajuda, ${count} não lidos`:'Pedidos de ajuda'}>
      <Bell aria-hidden="true" /><span>Pedidos de ajuda</span>{count>0&&<b aria-hidden="true">{count>99?'99+':count}</b>}
    </button>
    {announcement&&<div className="master-escalation-toast" role="status" aria-live="polite"><CircleCheck aria-hidden="true" />{announcement}</div>}
    {open&&<div className="master-escalation-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget){setOpen(false);setSelected(null);}}}>
      <section id="master-escalation-dialog" ref={panelRef} className="master-escalation-panel" role="dialog" aria-modal="true" aria-labelledby="master-escalation-title" tabIndex={-1}>
        <header><div><span className="master-escalation-kicker">Conta Master</span><h2 id="master-escalation-title">Pedidos de ajuda</h2><p>Solicitações enviadas pela equipe pelo assistente.</p></div><button type="button" onClick={()=>{setOpen(false);setSelected(null);}} aria-label="Fechar pedidos de ajuda"><X aria-hidden="true" /></button></header>
        {error&&<p className="master-escalation-error" role="alert">{error}</p>}
        <div className="master-escalation-list" aria-busy={loading}>
          {loading&&<div className="master-escalation-loading" role="status"><LoaderCircle className="assistant-spin" aria-hidden="true" />Carregando solicitações…</div>}
          {!loading&&!rows.length&&<div className="master-escalation-empty"><Bell aria-hidden="true" /><strong>Nenhum pedido de ajuda</strong><p>Quando alguém pedir atendimento pela ajuda do sistema, ele aparecerá aqui.</p></div>}
          {rows.map(row=>{
            const expanded=selected===row.id;
            return <article key={row.id} className={`master-escalation-card ${!row.readAt?'is-unread':''} ${expanded?'is-expanded':''}`}>
              <button type="button" className="master-escalation-row" disabled={busyId===row.id} onClick={()=>void openRequest(row)} aria-expanded={expanded}>
                <span className="master-escalation-unread-dot" aria-hidden="true" />
                <span className="master-escalation-row-copy"><strong>{row.requesterName}</strong><small>{row.screen} · {formatDate(row.createdAt)}</small><span>{row.question}</span></span>
                <span className={`master-escalation-status status-${row.status}`}>{row.status==='nova'?'Nova':row.status==='em_andamento'?'Em andamento':'Resolvida'}</span>
              </button>
              {expanded&&<div className="master-escalation-details">
                <div><span>Tela</span><strong>{row.screen}</strong></div>
                <div><span>Pergunta</span><p>{row.question}</p></div>
                {row.summary&&<div><span>Resumo da conversa</span><p className="master-escalation-summary">{row.summary}</p></div>}
                {row.status==='resolvida'&&row.answer&&<div><span>Resposta enviada</span><p className="master-escalation-answer">{row.answer}</p></div>}
                {row.status!=='resolvida'&&<div className="master-escalation-reply">
                  <label htmlFor={`reply-${row.id}`}>Responder à equipe</label>
                  <textarea id={`reply-${row.id}`} value={reply} maxLength={REPLY_LIMIT} disabled={busyId===row.id} placeholder="Escreva a resposta que a pessoa verá no chat do assistente." onChange={event=>setReply(event.target.value)} />
                </div>}
                <div className="master-escalation-actions">
                  {row.status==='nova'&&<button type="button" className="master-escalation-secondary" disabled={busyId===row.id} onClick={()=>void changeStatus(row,'em_andamento')}>{busyId===row.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:<Clock3 aria-hidden="true"/>}Assumir pedido</button>}
                  {row.status!=='resolvida'&&<button type="button" className="master-escalation-resolve" disabled={busyId===row.id||!reply.trim()} onClick={()=>void sendReply(row)}>{busyId===row.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:<Send aria-hidden="true"/>}Responder e resolver</button>}
                  {row.status!=='resolvida'&&<button type="button" className="master-escalation-secondary" disabled={busyId===row.id} onClick={()=>void changeStatus(row,'resolvida')}>{busyId===row.id?<LoaderCircle className="assistant-spin" aria-hidden="true"/>:<CheckCheck aria-hidden="true"/>}Resolver sem resposta</button>}
                  {row.status==='resolvida'&&<span className="master-escalation-resolved"><Check aria-hidden="true"/>Concluído em {row.resolvedAt?formatDate(row.resolvedAt):'—'}</span>}
                </div>
              </div>}
            </article>;
          })}
        </div>
      </section>
    </div>}
  </>;
}
