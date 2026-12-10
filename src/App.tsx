import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  formatFriendlyError,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase.ts';
import { ensureUserProfile, loadPublicAndAccessibleData } from './lib/sahayaData.ts';
import { t } from './lib/i18n.ts';
import type {
  Campaign,
  LanguageCode,
  ReliefOrder,
  SahayaCase,
  UserProfile,
  VolunteerOpportunity,
  Warehouse,
} from './types/sahaya.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CommunityHome } from './components/CommunityHome.tsx';
import { OperationsCommandCentre } from './components/OperationsCommandCentre.tsx';
import { CasePassportWorkspace } from './components/CasePassportWorkspace.tsx';
import { ReliefOrderManager } from './components/ReliefOrderManager.tsx';
import { PipAssistantDrawer } from './components/PipAssistantDrawer.tsx';
import { ReportNeedModal } from './components/ReportNeedModal.tsx';
import { DemoQrModal } from './components/DemoQrModal.tsx';

type ActiveView = 'community' | 'operations' | 'passport' | 'orders';

function SahayaAppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [activeView, setActiveView] = useState<ActiveView>('community');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const [cases, setCases] = useState<SahayaCase[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [orders, setOrders] = useState<ReliefOrder[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerOpportunity[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pipOpen, setPipOpen] = useState(false);
  const [reportModal, setReportModal] = useState<{
    open: boolean;
    mode: 'emergency' | 'supplies';
  }>({ open: false, mode: 'emergency' });
  const [demoQrCampaign, setDemoQrCampaign] = useState<Campaign | null>(null);

  const strings = t(language);

  useEffect(() => {
    testFirestoreConnection();
    let cancelled = false;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        let nextProfile: UserProfile | null = null;
        let nextIsStaff = u.email === 'tejeswaninandyala1104@gmail.com';
        try {
          const res = await ensureUserProfile({
            uid: u.uid,
            displayName: u.displayName || u.email || 'SAHAYA User',
            email: u.email,
            preferredLanguage: language,
          });
          nextProfile = res.profile;
          nextIsStaff = res.isStaff;
        } catch (err) {
          console.error('Profile sync error:', err);
        }
        if (cancelled) return;
        setProfile(nextProfile);
        setIsStaff(nextIsStaff);
        setFirebaseUser(u);
      } else {
        if (cancelled) return;
        setProfile(null);
        setIsStaff(false);
        setFirebaseUser(null);
      }
      setAuthReady(true);
    });
    return () => {
      cancelled = true;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshData = useCallback(async () => {
    if (!authReady) return;
    setLoadingData(true);
    setLoadError(null);
    try {
      const data = await loadPublicAndAccessibleData({
        userUid: firebaseUser?.uid,
        isStaff,
      });
      setCases(data.cases);
      setWarehouses(data.warehouses);
      setOrders(data.orders);
      setCampaigns(data.campaigns);
      setVolunteers(data.volunteers);
      if (data.cases.length > 0) {
        setSelectedCaseId((prev) => prev || data.cases[0].id);
      }
    } catch (err) {
      setLoadError(formatFriendlyError(err, 'Unable to load SAHAYA ONE records.'));
    } finally {
      setLoadingData(false);
    }
  }, [authReady, firebaseUser?.uid, isStaff]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const selectedCase =
    cases.find((c) => c.id === selectedCaseId) || (cases.length > 0 ? cases[0] : null);

  const openCasePassport = (caseId: string) => {
    setSelectedCaseId(caseId);
    setActiveView('passport');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#eef3ee] text-[#14261c] flex flex-col">
      {/* Top Bar Contract: Exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#f8faf7] border-b border-[#c7d7c8]">
        <div className="max-w-[1320px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('community')}
            className="text-lg font-bold tracking-tight text-[#14261c] font-display whitespace-nowrap shrink-0"
          >
            SAHAYA ONE
          </button>

          {/* Zone 2: 4 concise single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#344d3e]">
            <button
              type="button"
              onClick={() => setActiveView('community')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#14261c] ${
                activeView === 'community' ? 'text-[#1f5135] font-semibold underline underline-offset-8' : ''
              }`}
            >
              {strings.navCommunity}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('operations')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#14261c] ${
                activeView === 'operations' ? 'text-[#1f5135] font-semibold underline underline-offset-8' : ''
              }`}
            >
              {strings.navOperations}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('passport')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#14261c] ${
                activeView === 'passport' ? 'text-[#1f5135] font-semibold underline underline-offset-8' : ''
              }`}
            >
              {strings.navPassports}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('orders')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#14261c] ${
                activeView === 'orders' ? 'text-[#1f5135] font-semibold underline underline-offset-8' : ''
              }`}
            >
              {strings.navOrders}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => setReportModal({ open: true, mode: 'emergency' })}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1f5135] rounded-lg hover:bg-[#163d27] transition-colors whitespace-nowrap shrink-0"
              >
                {strings.reportEmergency}
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  setLoadError(null);
                  try {
                    await signInWithGoogle();
                  } catch (err) {
                    setLoadError(err instanceof Error ? err.message : 'Google Sign-In failed.');
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#14261c] rounded-lg hover:bg-[#203b2c] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {authBusy ? 'Signing in...' : strings.signInAction}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Secondary Mobile Nav + Account Context Strip (outside Top Bar) */}
      <div className="bg-[#e2ebe2] border-b border-[#c7d7c8]">
        <div className="max-w-[1320px] mx-auto px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#344d3e]">
          <div className="flex md:hidden items-center gap-4 overflow-x-auto">
            <button type="button" onClick={() => setActiveView('community')} className="whitespace-nowrap font-medium">
              {strings.navCommunity}
            </button>
            <button type="button" onClick={() => setActiveView('operations')} className="whitespace-nowrap font-medium">
              {strings.navOperations}
            </button>
            <button type="button" onClick={() => setActiveView('passport')} className="whitespace-nowrap font-medium">
              {strings.navPassports}
            </button>
            <button type="button" onClick={() => setActiveView('orders')} className="whitespace-nowrap font-medium">
              {strings.navOrders}
            </button>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <span>
              {firebaseUser
                ? `Signed in as ${profile?.displayName || firebaseUser.displayName || 'User'} · Role: ${
                    isStaff ? 'Coordinator / Admin' : 'Community Reporter'
                  }`
                : 'Public Community Mode · Sign in with Google to submit cases or manage relief orders'}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setPipOpen(true)}
              className="font-semibold text-[#1f5135] hover:underline whitespace-nowrap"
            >
              {strings.askPip}
            </button>
            {firebaseUser && (
              <button
                type="button"
                onClick={() => signOutUser()}
                className="text-[#344d3e] hover:text-[#14261c] whitespace-nowrap"
              >
                {strings.signOutAction}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Viewport */}
      <main className="flex-1">
        {loadError && (
          <div className="max-w-[1320px] mx-auto px-6 pt-6">
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-xs flex items-center justify-between gap-4">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={refreshData}
                className="px-3 py-1 bg-white border border-red-300 rounded text-red-800 font-medium"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {loadingData && cases.length === 0 ? (
          <div className="max-w-[1200px] mx-auto px-6 py-16 space-y-4">
            <div className="h-8 w-64 bg-[#c7d7c8] rounded" />
            <div className="h-48 w-full bg-[#c7d7c8] rounded-xl" />
          </div>
        ) : (
          <>
            {activeView === 'community' && (
              <CommunityHome
                language={language}
                onChangeLanguage={setLanguage}
                cases={cases}
                warehouses={warehouses}
                campaigns={campaigns}
                volunteers={volunteers}
                user={
                  firebaseUser
                    ? {
                        uid: firebaseUser.uid,
                        displayName: firebaseUser.displayName || 'Community Member',
                      }
                    : null
                }
                onOpenReportModal={(mode) => setReportModal({ open: true, mode })}
                onOpenPip={() => setPipOpen(true)}
                onSelectCasePassport={openCasePassport}
                onOpenDemoQr={(camp) => setDemoQrCampaign(camp)}
                onRefreshData={refreshData}
              />
            )}

            {activeView === 'operations' && (
              <OperationsCommandCentre
                cases={cases}
                warehouses={warehouses}
                orders={orders}
                campaigns={campaigns}
                isStaff={isStaff}
                user={
                  firebaseUser
                    ? {
                        uid: firebaseUser.uid,
                        displayName: firebaseUser.displayName || 'Coordinator',
                      }
                    : null
                }
                onSelectCase={openCasePassport}
                onOpenReliefOrders={() => setActiveView('orders')}
                onRefreshData={refreshData}
              />
            )}

            {activeView === 'passport' && (
              selectedCase ? (
                <CasePassportWorkspace
                  targetCase={selectedCase}
                  allCases={cases}
                  warehouses={warehouses}
                  orders={orders}
                  isStaff={isStaff}
                  user={
                    firebaseUser
                      ? {
                          uid: firebaseUser.uid,
                          displayName: firebaseUser.displayName || 'Coordinator',
                        }
                      : null
                  }
                  onBack={() => setActiveView(isStaff ? 'operations' : 'community')}
                  onRefreshData={refreshData}
                  onOpenOrdersTab={() => setActiveView('orders')}
                />
              ) : (
                <div className="max-w-[900px] mx-auto px-6 py-16 text-center space-y-4">
                  <h2 className="text-xl font-semibold text-[#14261c]">
                    No Case Passport Selected Yet
                  </h2>
                  <p className="text-sm text-[#344d3e]">
                    Report a new emergency or load the simulated scenario from Operations Command Centre to inspect a full Case Passport.
                  </p>
                  <button
                    type="button"
                    onClick={() => setReportModal({ open: true, mode: 'emergency' })}
                    className="px-5 py-2.5 bg-[#1f5135] text-white text-sm font-medium rounded-lg hover:bg-[#163d27]"
                  >
                    {strings.reportEmergency}
                  </button>
                </div>
              )
            )}

            {activeView === 'orders' && (
              <ReliefOrderManager
                orders={orders}
                cases={cases}
                warehouses={warehouses}
                isStaff={isStaff}
                user={
                  firebaseUser
                    ? {
                        uid: firebaseUser.uid,
                        displayName: firebaseUser.displayName || 'Coordinator',
                      }
                    : null
                }
                onSelectCase={openCasePassport}
                onRefreshData={refreshData}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="bg-[#f8faf7] border-t border-[#c7d7c8] mt-12">
        <div className="max-w-[1320px] mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#526b5c]">
          <p>SAHAYA ONE · Every Need Has a Next Step · Proof-to-Action Humanitarian Operating System</p>
          <p>Demo QR Mode Active (No Real Money Processed) · Cloud Run Ready</p>
        </div>
      </footer>

      <PipAssistantDrawer
        isOpen={pipOpen}
        onClose={() => setPipOpen(false)}
        language={language}
        onChangeLanguage={setLanguage}
        cases={cases}
        warehouses={warehouses}
      />

      <ReportNeedModal
        isOpen={reportModal.open}
        initialMode={reportModal.mode}
        onClose={() => setReportModal({ ...reportModal, open: false })}
        user={
          firebaseUser
            ? {
                uid: firebaseUser.uid,
                displayName: firebaseUser.displayName || 'Community Reporter',
              }
            : null
        }
        onCreated={(caseId) => {
          refreshData();
          openCasePassport(caseId);
        }}
      />

      <DemoQrModal
        campaign={demoQrCampaign}
        onClose={() => setDemoQrCampaign(null)}
        user={
          firebaseUser
            ? {
                uid: firebaseUser.uid,
                displayName: firebaseUser.displayName || 'Community Supporter',
              }
            : null
        }
        onContributed={refreshData}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SahayaAppContent />
    </ErrorBoundary>
  );
}
