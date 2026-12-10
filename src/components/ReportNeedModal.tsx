import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { NeedCategory, SupplyRequirement } from '../types/sahaya.ts';
import { createCasePassport } from '../lib/sahayaData.ts';
import { formatFriendlyError, signInWithGoogle } from '../lib/firebase.ts';

interface ReportNeedModalProps {
  isOpen: boolean;
  initialMode: 'emergency' | 'supplies';
  onClose: () => void;
  user: { uid: string; displayName: string } | null;
  onCreated: (caseId: string, caseCode: string) => void;
}

const CATEGORIES: NeedCategory[] = [
  'Water & Sanitation',
  'Medical Aid',
  'Food & Rations',
  'Shelter & Bedding',
  'Power & Communications',
  'Rescue & Evacuation',
];

export function ReportNeedModal({
  isOpen,
  initialMode,
  onClose,
  user,
  onCreated,
}: ReportNeedModalProps) {
  const [title, setTitle] = useState('');
  const [communityName, setCommunityName] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [landmark, setLandmark] = useState('');
  const [category, setCategory] = useState<NeedCategory>(
    initialMode === 'supplies' ? 'Food & Rations' : 'Water & Sanitation'
  );
  const [reportedSituation, setReportedSituation] = useState('');
  const [peopleAffected, setPeopleAffected] = useState(50);
  const [vulnerableCount, setVulnerableCount] = useState(10);
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [isPublicVisible, setIsPublicVisible] = useState(true);
  const [supplies, setSupplies] = useState<SupplyRequirement[]>([
    { itemName: 'Clean Drinking Water Jerrycans', unit: 'units', requestedQty: 100, fulfilledQty: 0 },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory(initialMode === 'supplies' ? 'Food & Rations' : 'Water & Sanitation');
      setError(null);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const handleSignIn = async () => {
    setAuthLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const addSupplyLine = () => {
    if (supplies.length >= 8) return;
    setSupplies([
      ...supplies,
      { itemName: '', unit: 'units', requestedQty: 25, fulfilledQty: 0 },
    ]);
  };

  const updateSupplyLine = (idx: number, patch: Partial<SupplyRequirement>) => {
    setSupplies(supplies.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeSupplyLine = (idx: number) => {
    if (supplies.length <= 1) return;
    setSupplies(supplies.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const cleanedSupplies = supplies
      .filter((s) => s.itemName.trim() && s.requestedQty > 0)
      .map((s) => ({
        itemName: s.itemName.trim(),
        unit: s.unit.trim() || 'units',
        requestedQty: Math.max(1, Math.round(s.requestedQty)),
        fulfilledQty: 0,
      }));

    if (cleanedSupplies.length === 0) {
      setError('Please include at least one required supply item with a valid quantity.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCasePassport({
        title,
        communityName,
        district,
        state,
        landmark,
        category,
        reportedSituation,
        peopleAffected,
        vulnerableCount,
        evidenceNotes,
        requiredSupplies: cleanedSupplies,
        contactPhone,
        exactAddress,
        reporterUid: user.uid,
        reporterName: user.displayName,
        isPublicVisible,
      });
      onCreated(created.caseId, created.caseCode);
      onClose();
    } catch (err) {
      setError(formatFriendlyError(err, 'Unable to submit case report.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#14261c]/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-label="Submit SAHAYA Case Passport Report"
    >
      <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="p-6 border-b border-[#c7d7c8] bg-[#e2ebe2] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#14261c]">
              {initialMode === 'supplies' ? 'Request Essential Supplies' : 'Report an Emergency Need'}
            </h2>
            <p className="text-xs text-[#344d3e] mt-1">
              Creates a unique SAHAYA Case Passport · Contact details remain private to coordinators.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report form"
            className="p-2 text-[#344d3e] hover:text-[#14261c] rounded-lg hover:bg-[#c7d7c8]/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <div className="p-8 space-y-4">
            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </div>
            )}
            <p className="text-sm text-[#344d3e] leading-relaxed">
              Sign in with Google so your Case Passport is linked to your account for live tracking, verification updates, and recipient confirmation.
            </p>
            <button
              type="button"
              disabled={authLoading}
              onClick={handleSignIn}
              className="px-5 py-2.5 bg-[#1f5135] text-white text-sm font-medium rounded-lg hover:bg-[#163d27] disabled:opacity-50 transition-colors"
            >
              {authLoading ? 'Opening Google Sign-In...' : 'Sign in with Google to Continue'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Short Situation Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Drinking water shortage in Ward 6 shelter"
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Community / Ward / Camp Name
                </label>
                <input
                  type="text"
                  required
                  value={communityName}
                  onChange={(e) => setCommunityName(e.target.value)}
                  placeholder="e.g., Ramnagar Relief Camp"
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Need Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NeedCategory)}
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  District / City
                </label>
                <input
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="e.g., Visakhapatnam"
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  State
                </label>
                <input
                  type="text"
                  required
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="e.g., Andhra Pradesh"
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  People Affected
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  required
                  value={peopleAffected}
                  onChange={(e) => setPeopleAffected(Number(e.target.value))}
                  className="w-full text-sm font-mono tabular-nums bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Vulnerable Residents (Elderly / Children / Medical)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={vulnerableCount}
                  onChange={(e) => setVulnerableCount(Number(e.target.value))}
                  className="w-full text-sm font-mono tabular-nums bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#344d3e] mb-1">
                Reported Situation Details
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={2000}
                value={reportedSituation}
                onChange={(e) => setReportedSituation(e.target.value)}
                placeholder="Describe what happened, immediate risks, and road access details if known."
                className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#344d3e]">
                  Required Supplies
                </label>
                <button
                  type="button"
                  onClick={addSupplyLine}
                  className="text-xs font-medium text-[#1f5135] hover:text-[#163d27] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Supply Item</span>
                </button>
              </div>
              {supplies.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    required
                    value={item.itemName}
                    onChange={(e) => updateSupplyLine(idx, { itemName: e.target.value })}
                    placeholder="Item name (e.g., Clean Drinking Water Jerrycans)"
                    className="col-span-6 text-xs bg-white border border-[#adc2af] rounded-lg px-3 py-2"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={item.requestedQty}
                    onChange={(e) =>
                      updateSupplyLine(idx, { requestedQty: Number(e.target.value) })
                    }
                    className="col-span-2 text-xs font-mono tabular-nums bg-white border border-[#adc2af] rounded-lg px-2.5 py-2"
                  />
                  <input
                    type="text"
                    required
                    value={item.unit}
                    onChange={(e) => updateSupplyLine(idx, { unit: e.target.value })}
                    placeholder="units"
                    className="col-span-3 text-xs bg-white border border-[#adc2af] rounded-lg px-2.5 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => removeSupplyLine(idx)}
                    aria-label="Remove supply line"
                    className="col-span-1 p-2 text-[#526b5c] hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#c7d7c8]">
              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Supporting Evidence / Local Contact Notes
                </label>
                <input
                  type="text"
                  value={evidenceNotes}
                  onChange={(e) => setEvidenceNotes(e.target.value)}
                  placeholder="e.g., Panchayat letter ref or clinic officer name"
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Landmark (Publicly Visible)
                </label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g., Near High School Gate"
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Private Contact Phone (Coordinators Only)
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full text-sm font-mono bg-white border border-[#adc2af] rounded-lg px-3.5 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#344d3e] mb-1">
                  Private Exact Street / Drop Point (Coordinators Only)
                </label>
                <input
                  type="text"
                  value={exactAddress}
                  onChange={(e) => setExactAddress(e.target.value)}
                  placeholder="Stored securely in isolated contact record"
                  className="w-full text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#344d3e]">
              <input
                type="checkbox"
                checked={isPublicVisible}
                onChange={(e) => setIsPublicVisible(e.target.checked)}
                className="rounded border-[#adc2af] accent-[#1f5135]"
              />
              <span>
                Allow Case ID lookup on public Community Tracker (no private phone or street address is ever shown publicly)
              </span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#c7d7c8]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#344d3e] hover:text-[#14261c]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-[#1f5135] text-white text-sm font-medium rounded-lg hover:bg-[#163d27] disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Creating Case Passport...' : 'Create Case Passport'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
