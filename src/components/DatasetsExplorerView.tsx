import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type {
  CustomerSegment,
  EnrichedCustomerRecord,
  MerchantRecord,
  SegmentSummary,
} from '../shared/types.ts';
import { formatPct, formatPkr } from '../shared/campaignEngine.ts';

interface DatasetsExplorerViewProps {
  merchants: MerchantRecord[];
  customers: EnrichedCustomerRecord[];
  segments: SegmentSummary[];
}

export function DatasetsExplorerView({
  merchants,
  customers,
  segments,
}: DatasetsExplorerViewProps) {
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | CustomerSegment>('ALL');
  const [merchantFilter, setMerchantFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (segmentFilter !== 'ALL' && c.segment !== segmentFilter) return false;
      if (merchantFilter !== 'ALL' && c.merchant_id !== merchantFilter) return false;
      if (
        q &&
        !c.customer_name.toLowerCase().includes(q) &&
        !c.customer_id.toLowerCase().includes(q) &&
        !c.merchant_name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [customers, merchantFilter, query, segmentFilter]);

  return (
    <div className="space-y-6">
      {/* Dataset 1: merchants */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Dataset 1: merchants (Embedded Synthetic Table)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Active merchant guardrails linked to <code className="font-mono">customers_sales</code> via{' '}
              <code className="font-mono">merchant_id</code>.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {merchants.length} records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="text-left py-2.5 px-6">merchant_id</th>
                <th className="text-left py-2.5 px-4">Merchant</th>
                <th className="text-left py-2.5 px-4">Category</th>
                <th className="text-right py-2.5 px-4">base_gross_margin_pct</th>
                <th className="text-right py-2.5 px-4">max_discount_pct</th>
                <th className="text-right py-2.5 px-4">min_margin_pct</th>
                <th className="text-right py-2.5 px-6">share (PKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {merchants.map((m) => (
                <tr key={m.merchant_id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono text-xs text-slate-600">{m.merchant_id}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{m.name}</div>
                    <div className="text-xs text-slate-500">{m.location}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{m.category}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                    {m.base_gross_margin_pct}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                    {m.max_discount_pct}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                    {m.min_margin_pct}%
                  </td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatPkr(m.share)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Segment Rollup */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {segments.map((seg) => (
          <div
            key={seg.segment}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">{seg.segment}</h3>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                {seg.customerCount} accounts
              </span>
            </div>
            <div className="space-y-1 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>90-day Spend</span>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {formatPkr(seg.totalSpend90dPkr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Avg Order Value</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatPkr(seg.avgOrderValuePkr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Avg Recency / Coupon Rate</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {seg.avgDaysSinceLastOrder}d · {formatPct(seg.avgCouponRatePct)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Dataset 2: customers_sales */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dataset 2: customers_sales (Joined & Segmented)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing {filteredCustomers.length} of {customers.length} synthetic customer accounts linked by{' '}
                <code className="font-mono">merchant_id</code>.
              </p>
            </div>

            {/* Interactive Segment Filter Tabs */}
            <div
              role="group"
              aria-label="Filter by customer segment"
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {(['ALL', 'VIP Repeaters', 'At-Risk Lapse', 'Deal Hunters'] as const).map((seg) => (
                <button
                  key={seg}
                  type="button"
                  onClick={() => setSegmentFilter(seg)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    segmentFilter === seg
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {seg === 'ALL' ? 'All Segments' : seg}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by customer name, ID, or merchant..."
                className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <select
              aria-label="Filter by merchant"
              value={merchantFilter}
              onChange={(e) => setMerchantFilter(e.target.value)}
              className="px-3 py-2 text-sm text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="ALL">All Merchants (3)</option>
              {merchants.map((m) => (
                <option key={m.merchant_id} value={m.merchant_id}>
                  {m.name} ({m.category})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="text-left py-2.5 px-6 font-medium">Customer</th>
                <th className="text-left py-2.5 px-4 font-medium">Merchant</th>
                <th className="text-left py-2.5 px-4 font-medium">Computed Segment</th>
                <th className="text-right py-2.5 px-4 font-medium">Orders (90d)</th>
                <th className="text-right py-2.5 px-4 font-medium">Recency</th>
                <th className="text-right py-2.5 px-4 font-medium">AOV (PKR)</th>
                <th className="text-right py-2.5 px-4 font-medium">90d Spend</th>
                <th className="text-right py-2.5 px-6 font-medium">Coupon Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 px-6 text-center text-sm text-slate-500">
                    No customer records match your current search and filter criteria.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr key={c.customer_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-6">
                      <div className="font-medium text-slate-900">{c.customer_name}</div>
                      <div className="font-mono text-[11px] text-slate-400">{c.customer_id}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                      {c.merchant_name}
                      <span className="text-slate-400"> · {c.merchant_category}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div
                        className={`font-medium ${
                          c.segment === 'VIP Repeaters'
                            ? 'text-emerald-700'
                            : c.segment === 'At-Risk Lapse'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {c.segment}
                      </div>
                      <div className="text-[11px] text-slate-500">{c.segmentation_reason}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {c.orders_90d}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {c.days_since_last_order}d
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {formatPkr(c.avg_order_value_pkr)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatPkr(c.total_spend_90d_pkr)}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums text-slate-800">
                      {Math.round(c.coupon_redemption_rate * 100)}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
