import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Truck, XCircle } from 'lucide-react';
import type {
  OrderSupplyLine,
  ReliefOrder,
  ReliefOrderDispatchStatus,
  SahayaCase,
  Warehouse,
} from '../types/sahaya.ts';
import { createReliefOrderRecord, updateReliefOrderStatus } from '../lib/sahayaData.ts';
import { formatFriendlyError } from '../lib/firebase.ts';

interface ReliefOrderManagerProps {
  orders: ReliefOrder[];
  cases: SahayaCase[];
  warehouses: Warehouse[];
  isStaff: boolean;
  user: { uid: string; displayName: string } | null;
  onSelectCase: (caseId: string) => void;
  onRefreshData: () => void;
}

export function ReliefOrderManager({
  orders,
  cases,
  warehouses,
  isStaff,
  user,
  onSelectCase,
  onRefreshData,
}: ReliefOrderManagerProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReliefOrderDispatchStatus>('ALL');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedCaseId, setSelectedCaseId] = useState(cases[0]?.id || '');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(warehouses[0]?.id || '');
  const [customItemName, setCustomItemName] = useState('Clean Drinking Water Jerrycans');
  const [customQty, setCustomQty] = useState(50);
  const [customUnit, setCustomUnit] = useState('units');

  const [evidenceModal, setEvidenceModal] = useState<{
    order: ReliefOrder;
    mode: 'DELIVERED' | 'CANCELLED';
  } | null>(null);
  const [modalText, setModalText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if ((!selectedCaseId || !cases.some((c) => c.id === selectedCaseId)) && cases.length > 0) {
      setSelectedCaseId(cases[0].id);
    }
  }, [cases, selectedCaseId]);

  useEffect(() => {
    if ((!selectedWarehouseId || !warehouses.some((w) => w.id === selectedWarehouseId)) && warehouses.length > 0) {
      setSelectedWarehouseId(warehouses[0].id);
    }
  }, [warehouses, selectedWarehouseId]);

  const filteredOrders = orders.filter((o) =>
    statusFilter === 'ALL' ? true : o.dispatchStatus === statusFilter
  );

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isStaff) return;
    const targetCase = cases.find((c) => c.id === selectedCaseId) || cases[0];
    const wh = warehouses.find((w) => w.id === selectedWarehouseId) || warehouses[0];
    if (!targetCase || !wh) {
      setError('Select both a valid Case Passport and source Warehouse.');
      return;
    }

    const lines: OrderSupplyLine[] = [
      {
        itemName: customItemName.trim(),
        unit: customUnit.trim() || 'units',
        quantity: Math.max(1, Math.round(customQty)),
      },
    ];

    setBusyId('create');
    setError(null);
    try {
      await createReliefOrderRecord({
        targetCase,
        warehouse: wh,
        lines,
        actorUid: user.uid,
        actorName: user.displayName,
        initialStatus: 'PENDING_REVIEW',
      });
      setShowCreateForm(false);
      onRefreshData();
    } catch (err) {
      setError(formatFriendlyError(err, 'Unable to create relief order.'));
    } finally {
      setBusyId(null);
    }
  };

  const runOrderTransition = async (
    order: ReliefOrder,
    newStatus: ReliefOrderDispatchStatus,
    extra?: { completionEvidence?: string; cancellationReason?: string }
  ) => {
    if (!user || !isStaff) return;
    setBusyId(order.id);
    setError(null);
    try {
      await updateReliefOrderStatus({
        order,
        targetCase: cases.find((c) => c.id === order.caseId),
        warehouse: warehouses.find((w) => w.id === order.sourceWarehouseId),
        newStatus,
        actorUid: user.uid,
        actorName: user.displayName,
        completionEvidence: extra?.completionEvidence,
        cancellationReason: extra?.cancellationReason,
      });
      setEvidenceModal(null);
      setModalText('');
      onRefreshData();
    } catch (err) {
      setError(formatFriendlyError(err, 'Order transition failed.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#c7d7c8] pb-5">
        <div>
          <p className="text-xs font-medium text-[#526b5c]">
            Supply Chain Logistics · Synchronised with Warehouse Stock & Case Passports
          </p>
          <h1 className="text-3xl font-bold text-[#14261c] mt-1">Relief Order Management</h1>
        </div>
        <div className="flex items-center gap-3">
          <select
            aria-label="Filter relief orders by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReliefOrderDispatchStatus)}
            className="text-xs border border-[#adc2af] rounded-lg px-3 py-2 bg-white text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
          >
            <option value="ALL">All Dispatch Statuses</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="APPROVED">Approved</option>
            <option value="DISPATCHED">Dispatched</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="DELAYED">Delayed</option>
            <option value="DELIVERED">Delivered</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          {isStaff && (
            <button
              type="button"
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="px-4 py-2 bg-[#1f5135] text-white text-xs font-semibold rounded-lg hover:bg-[#163d27] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Relief Order</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5">
          {error}
        </div>
      )}

      {showCreateForm && isStaff && (
        <form
          onSubmit={handleCreateOrder}
          className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#14261c]">Create New Relief Order</h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block font-medium text-[#344d3e] mb-1">Linked Case Passport</label>
              <select
                value={selectedCaseId}
                onChange={(e) => setSelectedCaseId(e.target.value)}
                className="w-full border border-[#adc2af] rounded-lg px-3 py-2 bg-white text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.caseCode} — {c.title.slice(0, 48)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#344d3e] mb-1">Source Warehouse</label>
              <select
                value={selectedWarehouseId}
                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                className="w-full border border-[#adc2af] rounded-lg px-3 py-2 bg-white text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#344d3e] mb-1">Supply Item</label>
              <input
                type="text"
                required
                value={customItemName}
                onChange={(e) => setCustomItemName(e.target.value)}
                className="w-full bg-white text-[#14261c] border border-[#adc2af] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-[#344d3e] mb-1">Qty</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={customQty}
                  onChange={(e) => setCustomQty(Number(e.target.value))}
                  className="w-full font-mono tabular-nums bg-white text-[#14261c] border border-[#adc2af] rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#344d3e] mb-1">Unit</label>
                <input
                  type="text"
                  required
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  className="w-full bg-white text-[#14261c] border border-[#adc2af] rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 text-xs text-[#344d3e]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="px-4 py-2 bg-[#1f5135] text-white text-xs font-medium rounded-lg hover:bg-[#163d27]"
            >
              {busyId === 'create' ? 'Creating...' : 'Create Order'}
            </button>
          </div>
        </form>
      )}

      {/* Orders List */}
      <div className="space-y-4">
        {filteredOrders.map((ord) => (
          <div
            key={ord.id}
            className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#dce7dd] pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#526b5c]">
                  <span className="font-semibold text-[#14261c]">{ord.orderCode}</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => onSelectCase(ord.caseId)}
                    className="text-[#1f5135] hover:underline font-medium"
                  >
                    Case {ord.caseCode}
                  </button>
                  <span>·</span>
                  <span>{ord.dispatchStatus}</span>
                </div>
                <p className="text-sm font-semibold text-[#14261c]">
                  {ord.sourceWarehouseName} → {ord.destination}
                </p>
              </div>
              <div className="text-xs md:text-right">
                <p className="text-[#526b5c]">Coordinator: {ord.assignedCoordinatorName || ord.responsibleUserName}</p>
                <p className="font-medium text-[#14261c]">{ord.deliveryStatus}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-medium text-[#344d3e] mb-1">Requested & Approved Supplies</p>
                <div className="space-y-1">
                  {ord.requestedSupplies.map((line, i) => (
                    <div key={i} className="flex justify-between text-[#14261c] bg-[#e2ebe2] px-3 py-1.5 rounded">
                      <span>{line.itemName}</span>
                      <span className="font-mono tabular-nums">
                        {line.quantity} {line.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {ord.completionEvidence && (
                  <div className="p-3 bg-[#d4e2d5] border border-[#a8c3aa] rounded-lg text-[#173222]">
                    <span className="font-semibold">Completion Evidence: </span>
                    {ord.completionEvidence}
                  </div>
                )}
                {ord.cancellationReason && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-900">
                    <span className="font-semibold">Cancellation Reason: </span>
                    {ord.cancellationReason}
                  </div>
                )}

                {isStaff && !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(ord.dispatchStatus) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {ord.dispatchStatus === 'PENDING_REVIEW' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === ord.id}
                          onClick={() => runOrderTransition(ord, 'APPROVED')}
                          className="px-3 py-1.5 bg-[#1f5135] text-white rounded-lg font-medium hover:bg-[#163d27]"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ord.id}
                          onClick={() => runOrderTransition(ord, 'REJECTED')}
                          className="px-3 py-1.5 bg-[#f8faf7] border border-[#adc2af] text-red-700 rounded-lg font-medium hover:border-red-300"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {ord.dispatchStatus === 'APPROVED' && (
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => runOrderTransition(ord, 'DISPATCHED')}
                        className="px-3 py-1.5 bg-[#14261c] text-white rounded-lg font-medium hover:bg-[#203b2c] inline-flex items-center gap-1.5"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>Dispatch Vehicle</span>
                      </button>
                    )}

                    {(ord.dispatchStatus === 'DISPATCHED' || ord.dispatchStatus === 'DELAYED') && (
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => runOrderTransition(ord, 'IN_TRANSIT')}
                        className="px-3 py-1.5 bg-[#f8faf7] border border-[#adc2af] text-[#14261c] rounded-lg font-medium hover:border-[#1f5135]"
                      >
                        Mark In Transit
                      </button>
                    )}

                    {['DISPATCHED', 'IN_TRANSIT'].includes(ord.dispatchStatus) && (
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => runOrderTransition(ord, 'DELAYED')}
                        className="px-3 py-1.5 bg-amber-50 border border-amber-300 text-amber-900 rounded-lg font-medium"
                      >
                        Flag Delay
                      </button>
                    )}

                    {['APPROVED', 'DISPATCHED', 'IN_TRANSIT', 'DELAYED'].includes(ord.dispatchStatus) && (
                      <button
                        type="button"
                        disabled={busyId === ord.id}
                        onClick={() => {
                          setEvidenceModal({ order: ord, mode: 'DELIVERED' });
                          setModalText('');
                        }}
                        className="px-3 py-1.5 bg-[#1f5135] text-white rounded-lg font-medium hover:bg-[#163d27] inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Complete with Evidence</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyId === ord.id}
                      onClick={() => {
                        setEvidenceModal({ order: ord, mode: 'CANCELLED' });
                        setModalText('');
                      }}
                      className="px-3 py-1.5 bg-[#f8faf7] border border-[#adc2af] text-[#344d3e] rounded-lg font-medium hover:border-[#1f5135] inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}

        {filteredOrders.length === 0 && (
          <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-10 text-center text-sm text-[#526b5c]">
            No relief orders found for this filter.
          </div>
        )}
      </div>

      {evidenceModal && (
        <div className="fixed inset-0 z-50 bg-[#14261c]/45 flex items-center justify-center p-4">
          <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#14261c]">
              {evidenceModal.mode === 'DELIVERED'
                ? `Complete Order ${evidenceModal.order.orderCode} with Evidence`
                : `Cancel Order ${evidenceModal.order.orderCode}`}
            </h3>
            <p className="text-xs text-[#344d3e]">
              {evidenceModal.mode === 'DELIVERED'
                ? 'Enter delivery manifest reference, recipient sign-off name, and delivered quantities.'
                : 'Provide a clear operational reason for cancelling this relief order.'}
            </p>
            <textarea
              rows={3}
              required
              value={modalText}
              onChange={(e) => setModalText(e.target.value)}
              placeholder={
                evidenceModal.mode === 'DELIVERED'
                  ? 'e.g., Signed receipt #204 by Camp Officer, 120 blankets delivered intact'
                  : 'e.g., Bridge flooded, rerouting order from alternate depot'
              }
              className="w-full text-sm bg-white text-[#14261c] placeholder:text-[#526b5c] border border-[#adc2af] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEvidenceModal(null)}
                className="px-4 py-2 text-xs text-[#344d3e]"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!modalText.trim() || busyId === evidenceModal.order.id}
                onClick={() =>
                  runOrderTransition(
                    evidenceModal.order,
                    evidenceModal.mode,
                    evidenceModal.mode === 'DELIVERED'
                      ? { completionEvidence: modalText }
                      : { cancellationReason: modalText }
                  )
                }
                className="px-4 py-2 bg-[#1f5135] text-white text-xs font-medium rounded-lg hover:bg-[#163d27] disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
