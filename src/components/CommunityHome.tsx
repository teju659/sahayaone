import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Compass,
  HeartHandshake,
  MapPin,
  PackageCheck,
  Search,
  Users,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type Campaign,
  type LanguageCode,
  type SahayaCase,
  type VolunteerOpportunity,
  type Warehouse,
} from '../types/sahaya.ts';
import { t } from '../lib/i18n.ts';
import { signupForVolunteerOpportunity } from '../lib/sahayaData.ts';
import { formatFriendlyError, signInWithGoogle } from '../lib/firebase.ts';

interface CommunityHomeProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  cases: SahayaCase[];
  warehouses: Warehouse[];
  campaigns: Campaign[];
  volunteers: VolunteerOpportunity[];
  user: { uid: string; displayName: string } | null;
  onOpenReportModal: (mode: 'emergency' | 'supplies') => void;
  onOpenPip: () => void;
  onSelectCasePassport: (caseId: string) => void;
  onOpenDemoQr: (campaign: Campaign) => void;
  onRefreshData: () => void;
}

export function CommunityHome({
  language,
  onChangeLanguage,
  cases,
  warehouses,
  campaigns,
  volunteers,
  user,
  onOpenReportModal,
  onOpenPip,
  onSelectCasePassport,
  onOpenDemoQr,
  onRefreshData,
}: CommunityHomeProps) {
  const strings = t(language);
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const [trackQuery, setTrackQuery] = useState('');
  const [volunteerModalOpp, setVolunteerModalOpp] = useState<VolunteerOpportunity | null>(null);
  const [volAvailability, setVolAvailability] = useState('Immediate — 48 hours');
  const [volSkills, setVolSkills] = useState('');
  const [volSubmitting, setVolSubmitting] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [volMessage, setVolMessage] = useState<string | null>(null);

  const trackedCases = cases.filter((c) => {
    if (!trackQuery.trim()) return true;
    const q = trackQuery.trim().toLowerCase();
    return (
      c.caseCode.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.communityName.toLowerCase().includes(q) ||
      c.location.district.toLowerCase().includes(q)
    );
  });

  const handleVolunteerSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!volunteerModalOpp || !user) return;
    setVolSubmitting(true);
    try {
      await signupForVolunteerOpportunity({
        opportunity: volunteerModalOpp,
        userUid: user.uid,
        volunteerName: user.displayName,
        availability: volAvailability,
        skills: volSkills || volunteerModalOpp.skillsNeeded,
      });
      setVolMessage(`Registered for "${volunteerModalOpp.title}".`);
      setVolunteerModalOpp(null);
      onRefreshData();
    } catch (err) {
      setVolMessage(formatFriendlyError(err, 'Sign-up could not be completed.'));
    } finally {
      setVolSubmitting(false);
    }
  };

  return (
    <div dir={langMeta.scriptDirection || 'ltr'} className="space-y-14 pb-16">
      {/* Hero Split — Strict 2-column balance with items-stretch */}
      <section className="max-w-[1200px] mx-auto px-6 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#c7d7c8]">
          <p className="text-xs font-medium text-[#344d3e]">
            SAHAYA ONE · {strings.tagline} · {strings.demoPaymentBanner}
          </p>
          <div className="flex items-center gap-2">
            <label htmlFor="community-lang" className="text-xs text-[#526b5c]">
              Language
            </label>
            <select
              id="community-lang"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="text-xs bg-[#f8faf7] border border-[#adc2af] rounded-md px-2.5 py-1.5 text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#14261c] leading-[1.12]">
                {strings.heroTitle}
              </h1>
              <p className="text-base text-[#344d3e] leading-relaxed max-w-xl">
                {strings.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onOpenReportModal('emergency')}
                className="px-6 py-3 bg-[#1f5135] text-white text-sm font-semibold rounded-lg hover:bg-[#163d27] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <AlertCircle className="w-4 h-4" />
                <span>{strings.reportEmergency}</span>
              </button>
              <a
                href="#track-case"
                className="px-5 py-3 bg-[#f8faf7] border border-[#adc2af] text-[#14261c] text-sm font-medium rounded-lg hover:border-[#1f5135] hover:bg-[#e2ebe2] transition-colors whitespace-nowrap shrink-0"
              >
                {strings.trackMyCase}
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-xl overflow-hidden border border-[#c7d7c8] bg-[#e2ebe2] h-full min-h-[280px]">
              <img
                src="/src/assets/images/hero_sahaya_relief_1796880141391.jpg"
                alt="Coordinated humanitarian supply hub with water and medical aid"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* 4-column Action Strip directly below Hero Split */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
          <button
            type="button"
            onClick={() => onOpenReportModal('emergency')}
            className="text-left bg-[#f8faf7] border border-[#c7d7c8] hover:border-[#1f5135] rounded-xl p-5 transition-colors flex flex-col justify-between gap-3"
          >
            <AlertCircle className="w-5 h-5 text-red-700" />
            <div>
              <p className="text-sm font-semibold text-[#14261c]">{strings.reportEmergency}</p>
              <p className="text-xs text-[#526b5c] mt-1">
                Receive a Case ID and verification review
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenReportModal('supplies')}
            className="text-left bg-[#f8faf7] border border-[#c7d7c8] hover:border-[#1f5135] rounded-xl p-5 transition-colors flex flex-col justify-between gap-3"
          >
            <PackageCheck className="w-5 h-5 text-[#1f5135]" />
            <div>
              <p className="text-sm font-semibold text-[#14261c]">{strings.requestSupplies}</p>
              <p className="text-xs text-[#526b5c] mt-1">
                Water, medical kits, dry rations, or shelter
              </p>
            </div>
          </button>

          <a
            href="#nearby-aid"
            className="text-left bg-[#f8faf7] border border-[#c7d7c8] hover:border-[#1f5135] rounded-xl p-5 transition-colors flex flex-col justify-between gap-3"
          >
            <Compass className="w-5 h-5 text-[#2b6644]" />
            <div>
              <p className="text-sm font-semibold text-[#14261c]">{strings.nearbyAssistance}</p>
              <p className="text-xs text-[#526b5c] mt-1">
                {warehouses.length} verified relief hubs listed
              </p>
            </div>
          </a>

          <button
            type="button"
            onClick={onOpenPip}
            className="text-left bg-[#f8faf7] border border-[#c7d7c8] hover:border-[#1f5135] rounded-xl p-5 transition-colors flex items-center gap-3.5"
          >
            <img
              src="/src/assets/images/pip_assistant_avatar_1796880143532.jpg"
              alt="Pip the rescue puppy assistant"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-[#a8c3aa] shrink-0"
            />
            <div>
              <p className="text-sm font-semibold text-[#14261c]">{strings.askPip}</p>
              <p className="text-xs text-[#526b5c] mt-1">
                Friendly guide in 12 Indian languages
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Track My Case Section */}
      <section id="track-case" className="max-w-[1200px] mx-auto px-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#c7d7c8] pb-4">
          <div>
            <h2 className="text-2xl font-semibold text-[#14261c]">{strings.trackMyCase}</h2>
            <p className="text-sm text-[#526b5c] mt-1">
              Look up any public Case ID to inspect verified progress, next responsible step, and remaining shortages.
            </p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#526b5c] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trackQuery}
              onChange={(e) => setTrackQuery(e.target.value)}
              placeholder="Search Case ID (e.g. SAH-2026-1041)"
              className="w-full text-sm bg-[#f8faf7] text-[#14261c] placeholder:text-[#526b5c] border border-[#adc2af] rounded-lg pl-9 pr-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
            />
          </div>
        </div>

        {trackedCases.length === 0 ? (
          <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-8 text-center space-y-2">
            <p className="text-sm font-medium text-[#14261c]">No matching cases found</p>
            <p className="text-xs text-[#526b5c]">
              Try clearing your search or submit a new emergency report above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {trackedCases.slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#526b5c] font-mono tabular-nums">
                    <span>{c.caseCode}</span>
                    <span>{c.isSimulated ? 'Simulated Case' : 'Live Case'}</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#14261c] leading-snug">
                    {c.title}
                  </h3>
                  <p className="text-xs text-[#344d3e]">
                    {c.communityName} · {c.location.district}, {c.location.state} · {c.peopleAffected} people
                  </p>
                </div>

                <div className="pt-3 border-t border-[#dce7dd] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#526b5c]">Lifecycle Status</span>
                    <span className="font-semibold text-[#14261c]">{c.status}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#526b5c]">Evidence</span>
                    <span className="text-[#344d3e]">{c.evidenceStatus}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectCasePassport(c.id)}
                    className="w-full mt-2 py-2 px-3 bg-[#e2ebe2] hover:bg-[#1f5135] hover:text-white text-[#14261c] border border-[#c7d7c8] hover:border-[#1f5135] rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                  >
                    <span>Open Case Passport</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Nearby Verified Assistance Hubs */}
      <section id="nearby-aid" className="max-w-[1200px] mx-auto px-6 space-y-6">
        <div className="border-b border-[#c7d7c8] pb-4">
          <h2 className="text-2xl font-semibold text-[#14261c]">{strings.nearbyAssistance}</h2>
          <p className="text-sm text-[#526b5c] mt-1">
            Verified humanitarian relief depots and public assistance collection points with tracked stock.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {warehouses.map((w) => {
            const totalFree = w.items.reduce(
              (acc, item) => acc + Math.max(0, item.availableQty - item.reservedQty),
              0
            );
            return (
              <div
                key={w.id}
                className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between text-xs text-[#526b5c] font-mono">
                  <span>{w.warehouseCode}</span>
                  <span className="tabular-nums text-[#2b6644] font-medium">{totalFree} units free</span>
                </div>
                <h3 className="text-base font-semibold text-[#14261c]">{w.name}</h3>
                <p className="text-xs text-[#344d3e] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#526b5c] shrink-0" />
                  <span>
                    {w.city}, {w.state}
                  </span>
                </p>
                <div className="pt-2 border-t border-[#dce7dd] space-y-1">
                  {w.items.slice(0, 3).map((it) => (
                    <div
                      key={it.sku}
                      className="flex items-center justify-between text-xs text-[#344d3e]"
                    >
                      <span className="truncate pr-2">{it.itemName}</span>
                      <span className="font-mono tabular-nums text-[#14261c] shrink-0">
                        {Math.max(0, it.availableQty - it.reservedQty)} {it.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Verified Campaigns with Demo QR Support */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-6">
        <div className="border-b border-[#c7d7c8] pb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-[#14261c]">{strings.campaignsTitle}</h2>
            <p className="text-sm text-[#526b5c] mt-1">
              Every campaign links directly to a verified Case Passport. {strings.demoPaymentBanner}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {campaigns.map((camp) => {
            const pct = Math.min(
              100,
              Math.round((camp.raisedAmountInr / Math.max(1, camp.targetAmountInr)) * 100)
            );
            return (
              <div
                key={camp.id}
                className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-[#e2ebe2] overflow-hidden">
                  <img
                    src={
                      camp.imagePath || '/src/assets/images/campaign_clean_water_1796880143693.jpg'
                    }
                    alt={camp.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <p className="text-xs text-[#526b5c] font-mono">
                      {camp.campaignCode} · {camp.category} · {camp.location}
                    </p>
                    <h3 className="text-lg font-semibold text-[#14261c]">{camp.title}</h3>
                    <p className="text-sm text-[#344d3e] leading-relaxed">
                      {camp.description}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2">
                    <div className="w-full h-2 bg-[#e2ebe2] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1f5135] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-[#14261c] font-semibold">
                        ₹{camp.raisedAmountInr.toLocaleString('en-IN')} demo pledged
                      </span>
                      <span className="text-[#526b5c]">
                        Goal ₹{camp.targetAmountInr.toLocaleString('en-IN')} ({pct}%)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenDemoQr(camp)}
                        className="flex-1 py-2.5 px-4 bg-[#1f5135] text-white text-xs font-semibold rounded-lg hover:bg-[#163d27] transition-colors flex items-center justify-center gap-2"
                      >
                        <HeartHandshake className="w-4 h-4" />
                        <span>Support via Demo QR</span>
                      </button>
                      {camp.linkedCaseId && (
                        <button
                          type="button"
                          onClick={() => onSelectCasePassport(camp.linkedCaseId!)}
                          className="py-2.5 px-4 bg-[#f8faf7] border border-[#adc2af] text-[#344d3e] text-xs font-medium rounded-lg hover:border-[#1f5135] hover:text-[#14261c] transition-colors"
                        >
                          View Case
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Volunteer Opportunities */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-6">
        <div className="border-b border-[#c7d7c8] pb-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-[#14261c]">{strings.volunteerTitle}</h2>
            <p className="text-sm text-[#526b5c] mt-1">
              Join verified local coordination shifts linked directly to active relief needs.
            </p>
          </div>
          {volMessage && <p className="text-xs font-medium text-[#2b6644]">{volMessage}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {volunteers.map((v) => (
            <div
              key={v.id}
              className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl p-5 flex items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <p className="text-xs text-[#526b5c]">
                  {v.location} · {v.status}
                </p>
                <h3 className="text-base font-semibold text-[#14261c]">{v.title}</h3>
                <p className="text-xs text-[#344d3e]">{v.skillsNeeded}</p>
                <p className="text-xs font-mono tabular-nums text-[#526b5c]">
                  {v.slotsFilled} / {v.slotsTotal} volunteers registered
                </p>
              </div>
              <button
                type="button"
                disabled={v.slotsFilled >= v.slotsTotal}
                onClick={() => setVolunteerModalOpp(v)}
                className="px-4 py-2 bg-[#14261c] text-white text-xs font-medium rounded-lg hover:bg-[#203b2c] disabled:opacity-40 whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Volunteer</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {volunteerModalOpp && (
        <div className="fixed inset-0 z-50 bg-[#14261c]/45 flex items-center justify-center p-4">
          <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-semibold text-[#14261c]">{volunteerModalOpp.title}</h3>
            <p className="text-xs text-[#526b5c]">{volunteerModalOpp.location}</p>
            {!user ? (
              <div className="space-y-3">
                <p className="text-sm text-[#344d3e]">
                  Please sign in with Google to register as a verified volunteer.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={async () => {
                      setAuthLoading(true);
                      try {
                        await signInWithGoogle();
                      } catch (err) {
                        setVolMessage(err instanceof Error ? err.message : 'Google Sign-In failed.');
                      } finally {
                        setAuthLoading(false);
                      }
                    }}
                    className="px-4 py-2 bg-[#1f5135] text-white text-xs font-medium rounded-lg hover:bg-[#163d27] disabled:opacity-50"
                  >
                    {authLoading ? 'Signing in...' : 'Sign in with Google'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVolunteerModalOpp(null)}
                    className="px-4 py-2 text-xs text-[#344d3e]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleVolunteerSignup} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#344d3e] mb-1">
                    Availability Window
                  </label>
                  <input
                    type="text"
                    required
                    value={volAvailability}
                    onChange={(e) => setVolAvailability(e.target.value)}
                    className="w-full text-sm bg-white text-[#14261c] border border-[#adc2af] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#344d3e] mb-1">
                    Relevant Skills / Languages Spoken
                  </label>
                  <input
                    type="text"
                    value={volSkills}
                    onChange={(e) => setVolSkills(e.target.value)}
                    placeholder={volunteerModalOpp.skillsNeeded}
                    className="w-full text-sm bg-white text-[#14261c] placeholder:text-[#526b5c] border border-[#adc2af] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setVolunteerModalOpp(null)}
                    className="px-4 py-2 text-xs font-medium text-[#344d3e]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={volSubmitting}
                    className="px-4 py-2 bg-[#1f5135] text-white text-xs font-medium rounded-lg hover:bg-[#163d27]"
                  >
                    {volSubmitting ? 'Registering...' : 'Confirm Shift'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
