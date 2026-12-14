export const EMAIL_TIMEZONES = ['America/Sao_Paulo', 'America/Manaus', 'America/Rio_Branco', 'America/Noronha'] as const;
export interface EmailPreferences {
  time: string;
  timezone: typeof EMAIL_TIMEZONES[number];
  /** Optional alternate destination; accepted and returned only for the single Master account. */
  destinatarioEmail?: string;
  content: { dueSoon: boolean; overdue: boolean; newCharges: boolean; receipts: boolean; payables: boolean; contractExpirations: boolean };
}
export const DEFAULT_EMAIL_PREFERENCES: EmailPreferences = {
  time: '08:00', timezone: 'America/Sao_Paulo',
  content: { dueSoon: true, overdue: true, newCharges: true, receipts: true, payables: true, contractExpirations: true },
};
export function normalizeEmailPreferences(value: unknown): EmailPreferences {
  const source = value && typeof value === 'object' ? value as Partial<EmailPreferences> : {};
  const content: Partial<EmailPreferences['content']> = source.content && typeof source.content === 'object' ? source.content : {};
  const timezone = EMAIL_TIMEZONES.find(zone => zone === source.timezone) ?? DEFAULT_EMAIL_PREFERENCES.timezone;
  return {
    time: typeof source.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(source.time) ? source.time : DEFAULT_EMAIL_PREFERENCES.time,
    timezone,
    ...(typeof source.destinatarioEmail === 'string' ? { destinatarioEmail: source.destinatarioEmail } : {}),
    content: {
      dueSoon: typeof content.dueSoon === 'boolean' ? content.dueSoon : DEFAULT_EMAIL_PREFERENCES.content.dueSoon,
      overdue: typeof content.overdue === 'boolean' ? content.overdue : DEFAULT_EMAIL_PREFERENCES.content.overdue,
      newCharges: typeof content.newCharges === 'boolean' ? content.newCharges : DEFAULT_EMAIL_PREFERENCES.content.newCharges,
      receipts: typeof content.receipts === 'boolean' ? content.receipts : DEFAULT_EMAIL_PREFERENCES.content.receipts,
      payables: typeof content.payables === 'boolean' ? content.payables : DEFAULT_EMAIL_PREFERENCES.content.payables,
      contractExpirations: typeof content.contractExpirations === 'boolean' ? content.contractExpirations : DEFAULT_EMAIL_PREFERENCES.content.contractExpirations,
    },
  };
}
export function emailScheduleAt(preferences: EmailPreferences, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: preferences.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part = (name: string) => parts.find(item => item.type === name)!.value;
  return { day: `${part('year')}-${part('month')}-${part('day')}`, due: `${part('hour')}:${part('minute')}` >= preferences.time };
}

/** UTC bounds for a calendar day in the recipient's timezone, including offset changes. */
export function emailDayWindow(day: string, timezone: string) {
  const midnight = (date: string) => {
    const desired = Date.parse(`${date}T00:00:00Z`);
    let candidate = desired;
    for (let i = 0; i < 3; i++) {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(candidate));
      const value = (key: string) => parts.find(part => part.type === key)!.value;
      const represented = Date.parse(`${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}:${value('second')}Z`);
      candidate += desired - represented;
    }
    return new Date(candidate).toISOString();
  };
  const next = new Date(`${day}T12:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
  return { start: midnight(day), end: midnight(next.toISOString().slice(0, 10)) };
}
