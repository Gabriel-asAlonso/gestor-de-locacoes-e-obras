/** View model for the approved Rateios visual preview. No operational API writes. */
export type RateioPartner = { id: string; name: string; initials: string };
export type RateioPeriod = { id: string; label: string; shortLabel: string; netCents: number; expenseCents: number };
export type RateioRuleOverrides = Record<string, number[]>;
export type RateioProperty = {
  id: string; name: string; city: string; cover: string;
  incomeCents: number; expenseCents: number; netCents: number;
  shares: number[]; specificRule: boolean; allocations: number[];
};
export type RateioPartnerResult = RateioPartner & {
  totalCents: number;
  sources: Array<RateioProperty & { amountCents: number; participation: number }>;
};
export type RateioSnapshot = {
  period: RateioPeriod; properties: RateioProperty[]; partners: RateioPartnerResult[];
  incomeCents: number; expenseCents: number; netCents: number;
};

export const RATEIO_DEMO_PARTNERS: RateioPartner[] = [
  { id: "helena", name: "Helena Martins", initials: "HM" },
  { id: "ricardo", name: "Ricardo Almeida", initials: "RA" },
  { id: "camila", name: "Camila Duarte", initials: "CD" },
  { id: "bruno", name: "Bruno Costa", initials: "BC" },
];
export const RATEIO_GENERAL_SHARES = [4000, 3000, 2000, 1000];
export const RATEIO_DEMO_PROPERTIES = [
  { id: "aurora", name: "Complexo Aurora", city: "São Paulo · SP", cover: "/properties/complexo-aurora.jpg", netWeight: 4200000, expenseWeight: 2280000, shares: null },
  { id: "horizonte", name: "Edifício Horizonte", city: "São Paulo · SP", cover: "/properties/edificio-horizonte.jpg", netWeight: 3360000, expenseWeight: 1940000, shares: [5000, 3000, 2000, 0] },
  { id: "alameda", name: "Shopping Alameda", city: "Campinas · SP", cover: "/properties/shopping-alameda.jpg", netWeight: 2880000, expenseWeight: 1520000, shares: [2500, 2500, 2500, 2500] },
  { id: "orla", name: "Centro Comercial Orla", city: "Santos · SP", cover: "/properties/centro-comercial-orla.jpg", netWeight: 1620000, expenseWeight: 840000, shares: null },
];
export const RATEIO_DEMO_PERIODS: RateioPeriod[] = [
  { id: "2026-05", label: "Maio 2026", shortLabel: "Mai.", netCents: 9500000, expenseCents: 5922000 },
  { id: "2026-06", label: "Junho 2026", shortLabel: "Jun.", netCents: 10100000, expenseCents: 6251000 },
  { id: "2026-07", label: "Julho 2026", shortLabel: "Jul.", netCents: 9200000, expenseCents: 6119400 },
  { id: "2026-08", label: "Agosto 2026", shortLabel: "Ago.", netCents: 11000000, expenseCents: 6645800 },
  { id: "2026-09", label: "Setembro 2026", shortLabel: "Set.", netCents: 10920000, expenseCents: 6448400 },
  { id: "2026-10", label: "Outubro 2026", shortLabel: "Out.", netCents: 12060000, expenseCents: 6580000 },
];

/** Largest remainder allocation: integer cents, stable ties in participant order. */
export function distributeRateioCents(totalCents: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(totalCents) || weights.some(value => !Number.isSafeInteger(value) || value < 0)) {
    throw new RangeError("O rateio exige centavos e pesos inteiros válidos.");
  }
  const denominator = weights.reduce((sum, value) => sum + BigInt(value), BigInt(0));
  if (!denominator) {
    if (totalCents) throw new RangeError("O rateio precisa de uma participação positiva.");
    return weights.map(() => 0);
  }
  const direction = totalCents < 0 ? -1 : 1;
  const absolute = BigInt(Math.abs(totalCents));
  const shares = weights.map((weight, index) => ({
    index, value: absolute * BigInt(weight) / denominator,
    remainder: absolute * BigInt(weight) % denominator,
  }));
  let pending = absolute - shares.reduce((sum, share) => sum + share.value, BigInt(0));
  const order = shares.slice().sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
  for (const share of order) {
    if (pending === BigInt(0)) break;
    share.value += BigInt(1);
    pending -= BigInt(1);
  }
  return shares.map(share => share.value === BigInt(0) ? 0 : Number(share.value) * direction);
}

export function validRateioShares(shares: number[]) {
  return shares.length === RATEIO_DEMO_PARTNERS.length
    && shares.every(value => Number.isInteger(value) && value >= 0 && value <= 10000)
    && shares.reduce((sum, value) => sum + value, 0) === 10000;
}

export function getRateioShares(propertyId: string, overrides: RateioRuleOverrides): number[] {
  const property = RATEIO_DEMO_PROPERTIES.find(item => item.id === propertyId);
  const shares = overrides[propertyId] ?? property?.shares ?? overrides.general ?? RATEIO_GENERAL_SHARES;
  if (!validRateioShares(shares)) throw new RangeError("Os percentuais precisam somar 100%.");
  return shares.slice();
}

export function buildRateioSnapshot(periodId: string, propertyId = "all", overrides: RateioRuleOverrides = {}): RateioSnapshot {
  const period = RATEIO_DEMO_PERIODS.find(item => item.id === periodId) ?? RATEIO_DEMO_PERIODS[RATEIO_DEMO_PERIODS.length - 1];
  const nets = distributeRateioCents(period.netCents, RATEIO_DEMO_PROPERTIES.map(item => item.netWeight));
  const expenses = distributeRateioCents(period.expenseCents, RATEIO_DEMO_PROPERTIES.map(item => item.expenseWeight));
  const properties: RateioProperty[] = RATEIO_DEMO_PROPERTIES.map((property, index) => {
    const shares = getRateioShares(property.id, overrides);
    return {
      id: property.id, name: property.name, city: property.city, cover: property.cover,
      incomeCents: nets[index] + expenses[index], expenseCents: expenses[index], netCents: nets[index],
      shares, specificRule: Boolean(property.shares || overrides[property.id]),
      allocations: distributeRateioCents(nets[index], shares),
    };
  }).filter(property => propertyId === "all" || property.id === propertyId);
  return {
    period, properties,
    partners: RATEIO_DEMO_PARTNERS.map((partner, index) => ({
      ...partner,
      totalCents: properties.reduce((sum, property) => sum + property.allocations[index], 0),
      sources: properties.map(property => ({ ...property, amountCents: property.allocations[index], participation: property.shares[index] })),
    })),
    incomeCents: properties.reduce((sum, property) => sum + property.incomeCents, 0),
    expenseCents: properties.reduce((sum, property) => sum + property.expenseCents, 0),
    netCents: properties.reduce((sum, property) => sum + property.netCents, 0),
  };
}

export function getRateioHistory(partnerId: string, periodId: string, propertyId = "all", overrides: RateioRuleOverrides = {}) {
  const end = RATEIO_DEMO_PERIODS.findIndex(period => period.id === periodId);
  return RATEIO_DEMO_PERIODS.slice(0, (end < 0 ? RATEIO_DEMO_PERIODS.length - 1 : end) + 1).map(period => ({
    ...period,
    amountCents: buildRateioSnapshot(period.id, propertyId, overrides).partners.find(partner => partner.id === partnerId)?.totalCents ?? 0,
  }));
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const currencyCompact = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const rateioMoney = (cents: number, compact = false) => (compact && cents % 100 === 0 ? currencyCompact : currency).format(cents / 100);
export const rateioPercent = (value: number, total: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(total ? value / total * 100 : 0) + "%";
export const rateioParticipation = (basisPoints: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(basisPoints / 100) + "%";
export function rateioPercentageInput(value: string): number | null {
  if (!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().replace(",", ".").split(".");
  const parsed = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return parsed <= 10000 ? parsed : null;
}
