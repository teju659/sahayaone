import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  Filter,
  MapPin,
  Search,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import type {
  Campaign,
  CaseStatus,
  NeedCategory,
  ReliefOrder,
  SahayaCase,
  Warehouse,
} from '../types/sahaya.ts';
import { seedInitialSahayaRecords } from '../lib/sahayaData.ts';
import { formatFriendlyError } from '../lib/firebase.ts';

interface OperationsCommandCentreProps {
  cases: SahayaCase[];
  warehouses: Warehouse[];
  orders: ReliefOrder[];
  campaigns: Campaign[];
  isStaff: boolean;
  user: { uid: string; displayName: string } | null;
  onSelectCase: (caseId: string) => void;
  onOpenReliefOrders: () => void;
  onRefreshData: () => void;
}

const STATUS_FILTERS: Array<'ALL' | CaseStatus> = [
  'ALL',
  'REPORTED',
  'UNDER REVIEW',
  'VERIFIED',
  'PRIORITISED',
  'ACTION PROPOSED',
  'APPROVED',
  'IN PROGRESS',
  'PARTIALLY RESOLVED',
  'RESOLVED',
  'AWAITING INFORMATION',
  'SUSPENDED',
];

const CATEGORY_FILTERS: Array<'ALL' | NeedCategory> = [
  'ALL',
  'Water & Sanitation',
  'Medical Aid',
  'Food & Rations',
  'Shelter & Bedding',
  'Power & Communications',
  'Rescue & Evacuation',
];

export function OperationsCommandCentre({
  cases,
  warehouses,
  orders,
  campaigns,
  isStaff,
  user,
  onSelectCase,
  onOpenReliefOrders,
  onRefreshData,
}: OperationsCommandCentreProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CaseStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NeedCategory>('ALL');
  const [dateWindow, setDateWindow] = useState<'ALL' | 'TODAY' | '7D'>('ALL');
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const activeCases = cases.filter(
      (c) => !['RESOLVED', 'CANCELLED', 'REJECTED'].includes(c.status)
    );
    const awaitingVerification = cases.filter((c) => c.evidenceStatus !== 'Human verified');
    const highPriority = activeCases.filter(
      (c) => c.priority === 'CRITICAL' || c.priority === 'HIGH'
    );
    const totalShortageLines = activeCases.reduce(
      (acc, c) => acc + (c.remainingShortages?.length ?? 0),
      0
    );
    const pendingApprovals = orders.filter(
      (o) => o.dispatchStatus === 'DRAFT' || o.dispatchStatus === 'PENDING_REVIEW'
    );
    const activeOrders = orders.filter((o) =>
      ['APPROVED', 'DISPATCHED', 'IN_TRANSIT', 'DELAYED'].includes(o.dispatchStatus)
    );
    const delayedOrders = orders.filter((o) => o.dispatchStatus === 'DELAYED');
    const totalCampaignInr = campaigns.reduce((acc, c) => acc + (c.raisedAmountInr || 0), 0);

    return {
      activeCount: activeCases.length,
      awaitingVerificationCount: awaitingVerification.length,
      highPriorityCount: highPriority.length,
      shortageLinesCount: totalShortageLines,
      pendingApprovalsCount: pendingApprovals.length,
      activeOrdersCount: activeOrders.length,
      delayedOrdersCount: delayedOrders.length,
      totalCampaignInr,
    };
  }, [cases, orders, campaigns]);

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      if (dateWindow !== 'ALL' && c.createdAt && typeof (c.createdAt as { toDate?: () => Date }).toDate === 'function') {
        const created = (c.createdAt as { toDate: () => Date }).toDate();
        const ageHours = (Date.now() - created.getTime()) / (1000 * 60 * 60);
        if (dateWindow === 'TODAY' && ageHours > 24) return false;
        if (dateWindow === '7D' && ageHours > 24 * 7) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          c.caseCode.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.communityName.toLowerCase().includes(q) ||
          c.location.district.toLowerCase().includes(q) ||
          c.location.state.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [cases, statusFilter, categoryFilter, dateWindow, searchQuery]);

  const handleSeedDemo = async () => {
    if (!user || !isStaff) return;
    setSeeding(true);
    setSeedError(null);
    try {
      await seedInitialSahayaRecords(user.uid, user.displayName);
      onRefreshData();
    } catch (err) {
      setSeedError(formatFriendlyError(err, 'Unable to seed sample data.'));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-6 py-8 space-y-8">
      {/* Header & Role Context */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#c7d7c8] pb-5">
        <div>
          <p className="text-xs font-medium text-[#526b5c]">
            Operations Command Centre · Real-Time Case & Supply Overview
          </p>
          <h1 className="text-3xl font-bold text-[#14261c] mt-1">
            Humanitarian Operations & Triage
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isStaff && user && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDemo}
              className="px-3.5 py-2 bg-[#f8faf7] border border-[#adc2af] text-[#14261c] text-xs font-medium rounded-lg hover:border-[#1f5135] hover:bg-[#e2ebe2] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5 text-[#1f5135]" />
              <span>{seeding ? 'Populating Scenario...' : 'Load Simulated Scenario'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenReliefOrders}
            className="px-4 py-2 bg-[#14261c] text-white text-xs font-medium rounded-lg hover:bg-[#203b2c] transition-colors whitespace-nowrap shrink-0"
          >
            Manage Relief Orders ({orders.length})
          </button>
        </div>
      </div>

      {seedError && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
          {seedError}
        </div>
      )}

      {!isStaff && (
        <div className="bg-[#d4e2d5] border border-[#a8c3aa] rounded-xl p-4 text-xs text-[#173222]">
          Viewing in public read mode. Sign in with an authorised coordinator/admin account to verify reports, trigger AI swarm runs, or approve relief dispatches.
        </div>
      )}

      {/* Operational KPI Grid — Strict tabular figures */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526b5c]">Active Unresolved Cases</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#14261c]">
            {metrics.activeCount}
          </p>
          <p className="text-xs text-[#526b5c]">
            {metrics.highPriorityCount} Critical / High priority
          </p>
        </div>

        <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526b5c]">Awaiting Human Verification</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-800">
            {metrics.awaitingVerificationCount}
          </p>
          <p className="text-xs text-[#526b5c]">Evidence confirmation required</p>
        </div>

        <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526b5c]">Active Relief Orders</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#1f5135]">
            {metrics.activeOrdersCount}
          </p>
          <p className="text-xs text-[#526b5c] font-mono tabular-nums">
            {metrics.pendingApprovalsCount} pending approval · {metrics.delayedOrdersCount} delayed
          </p>
        </div>

        <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526b5c]">Outstanding Shortage Lines</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700">
            {metrics.shortageLinesCount}
          </p>
          <p className="text-xs text-[#526b5c] font-mono tabular-nums">
            ₹{metrics.totalCampaignInr.toLocaleString('en-IN')} demo pledged
          </p>
        </div>
      </div>

      {/* Operational Alerts & Geographic Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#dce7dd] pb-3">
            <h2 className="text-base font-semibold text-[#14261c]">Operational Alerts</h2>
            <span className="text-xs font-mono tabular-nums text-[#526b5c]">
              {metrics.awaitingVerificationCount + metrics.delayedOrdersCount} items
            </span>
          </div>
          <div className="space-y-3">
            {cases
              .filter((c) => c.priority === 'CRITICAL' || c.evidenceStatus !== 'Human verified')
              .slice(0, 4)
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCase(c.id)}
                  className="w-full text-left p-3 rounded-lg border border-[#c7d7c8] hover:border-[#1f5135] hover:bg-[#e2ebe2]/50 transition-colors flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-mono text-red-700">
                      {c.caseCode} · {c.priority} · {c.evidenceStatus}
                    </p>
                    <p className="text-xs font-medium text-[#14261c] truncate">{c.title}</p>
                    <p className="text-xs text-[#526b5c] truncate">
                      Next: {c.nextPendingStep || 'Coordinator review'}
                    </p>
                  </div>
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                </button>
              ))}
            {cases.length === 0 && (
              <p className="text-xs text-[#526b5c]">
                No active operational alerts. Load the simulated scenario or report a case to begin.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#dce7dd] pb-3">
            <h2 className="text-base font-semibold text-[#14261c]">
              Warehouse Availability & Geographic Hubs
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#526b5c]">
              {warehouses.length} hubs
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {warehouses.map((wh) => {
              const avail = wh.items.reduce((a, b) => a + b.availableQty, 0);
              const resv = wh.items.reduce((a, b) => a + b.reservedQty, 0);
              return (
                <div key={wh.id} className="bg-[#eef3ee]/70 border border-[#c7d7c8] rounded-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono text-[#526b5c]">
                    <span>{wh.warehouseCode}</span>
                    <WarehouseIcon className="w-3.5 h-3.5 text-[#1f5135]" />
                  </div>
                  <p className="text-xs font-semibold text-[#14261c] leading-snug">{wh.name}</p>
                  <p className="text-xs text-[#344d3e] flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>
                      {wh.city}, {wh.state}
                    </span>
                  </p>
                  <div className="pt-2 border-t border-[#dce7dd] flex justify-between text-xs font-mono tabular-nums">
                    <span className="text-[#2b6644] font-medium">{avail - resv} free</span>
                    <span className="text-[#526b5c]">{resv} reserved</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Case Registry Table with Filters */}
      <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl overflow-hidden">
        <div className="p-5 border-b border-[#c7d7c8] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#1f5135]" />
            <h2 className="text-base font-semibold text-[#14261c]">Active Case Passports</h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#526b5c] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, location, title..."
                className="text-xs bg-white text-[#14261c] placeholder:text-[#526b5c] border border-[#adc2af] rounded-lg pl-8 pr-3 py-1.5 w-56 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CaseStatus)}
              className="text-xs border border-[#adc2af] rounded-lg px-2.5 py-1.5 bg-white text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {s === 'ALL' ? 'All Statuses' : s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | NeedCategory)}
              className="text-xs border border-[#adc2af] rounded-lg px-2.5 py-1.5 bg-white text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
            >
              {CATEGORY_FILTERS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'ALL' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by date window"
              value={dateWindow}
              onChange={(e) => setDateWindow(e.target.value as 'ALL' | 'TODAY' | '7D')}
              className="text-xs border border-[#adc2af] rounded-lg px-2.5 py-1.5 bg-white text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
            >
              <option value="ALL">All Dates</option>
              <option value="TODAY">Last 24h</option>
              <option value="7D">Last 7 Days</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#c7d7c8] bg-[#e2ebe2] text-xs font-medium text-[#344d3e]">
                <th className="py-3 px-4">Case ID</th>
                <th className="py-3 px-4">Title & Community</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Affected</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Evidence</th>
                <th className="py-3 px-4">Lifecycle Status</th>
                <th className="py-3 px-4 text-right">Passport</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce7dd] text-xs">
              {filteredCases.map((c) => (
                <tr key={c.id} className="hover:bg-[#e2ebe2]/50 transition-colors">
                  <td className="py-3 px-4 font-mono tabular-nums text-[#14261c] whitespace-nowrap">
                    {c.caseCode}
                    {c.isSimulated && (
                      <span className="block text-[11px] text-[#526b5c] font-sans">Simulated</span>
                    )}
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <p className="font-medium text-[#14261c] truncate">{c.title}</p>
                    <p className="text-[#526b5c] truncate">
                      {c.communityName} · {c.location.district}, {c.location.state}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-[#344d3e] whitespace-nowrap">{c.category}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#14261c]">
                    {c.peopleAffected}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap font-medium">
                    <span
                      className={
                        c.priority === 'CRITICAL'
                          ? 'text-red-700'
                          : c.priority === 'HIGH'
                          ? 'text-amber-800'
                          : 'text-[#344d3e]'
                      }
                    >
                      {c.priority}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[#344d3e] whitespace-nowrap">{c.evidenceStatus}</td>
                  <td className="py-3 px-4 font-semibold text-[#14261c] whitespace-nowrap">
                    {c.status}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectCase(c.id)}
                      className="inline-flex items-center gap-1 text-[#1f5135] hover:text-[#163d27] font-medium"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredCases.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#526b5c]">
                    No cases match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
