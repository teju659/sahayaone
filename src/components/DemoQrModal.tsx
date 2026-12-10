import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, X } from 'lucide-react';
import type { Campaign } from '../types/sahaya.ts';
import { recordDemoQrContribution } from '../lib/sahayaData.ts';
import { formatFriendlyError, parseJsonResponse, signInWithGoogle } from '../lib/firebase.ts';

interface DemoQrModalProps {
  campaign: Campaign | null;
  onClose: () => void;
  user: { uid: string; displayName: string } | null;
  onContributed: () => void;
}

const PRESET_AMOUNTS = [250, 500, 1500, 5000];

export function DemoQrModal({ campaign, onClose, user, onContributed }: DemoQrModalProps) {
  const [amountInr, setAmountInr] = useState<number>(500);
  const [qrPayload, setQrPayload] = useState<{
    upiUri: string;
    demoReferenceId: string;
    disclaimer: string;
  } | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!campaign) return null;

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

  const generateQr = async (amt: number) => {
    setLoadingQr(true);
    setError(null);
    setConfirmedCode(null);
    try {
      const res = await fetch('/api/payments/demo-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaignCode: campaign.campaignCode,
          campaignTitle: campaign.title,
          amountInr: Math.round(amt),
        }),
      });
      const data = await parseJsonResponse<{
        upiUri?: string;
        demoReferenceId?: string;
        disclaimer?: string;
        error?: string;
      }>(res);
      if (!res.ok || !data.upiUri || !data.demoReferenceId) {
        throw new Error(data.error || 'Could not generate Demo QR.');
      }
      setQrPayload({
        upiUri: data.upiUri,
        demoReferenceId: data.demoReferenceId,
        disclaimer: data.disclaimer || 'Demo QR mode — No real money processed.',
      });
    } catch (err) {
      setError(formatFriendlyError(err, 'QR generation failed.'));
    } finally {
      setLoadingQr(false);
    }
  };

  const confirmDemoContribution = async () => {
    if (!user || !qrPayload) return;
    setConfirming(true);
    setError(null);
    try {
      const code = await recordDemoQrContribution({
        campaign,
        amountInr,
        demoReferenceId: qrPayload.demoReferenceId,
        donorUid: user.uid,
        donorDisplayName: user.displayName,
      });
      setConfirmedCode(code);
      onContributed();
    } catch (err) {
      setError(formatFriendlyError(err, 'Unable to record demo contribution.'));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#14261c]/45 flex items-center justify-center p-4"
      role="dialog"
      aria-label="Demo QR Campaign Support"
    >
      <div className="bg-[#f8faf7] border border-[#c7d7c8] rounded-xl w-full max-w-md p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-amber-800">
              Demo QR Payment Mode · No real money processed
            </p>
            <h2 className="text-lg font-semibold text-[#14261c] mt-1">{campaign.title}</h2>
            <p className="text-xs text-[#526b5c] font-mono mt-0.5">
              {campaign.campaignCode} {campaign.linkedCaseCode ? `· Linked ${campaign.linkedCaseCode}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Demo QR modal"
            className="p-1.5 text-[#526b5c] hover:text-[#14261c] rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </div>
        )}

        {confirmedCode ? (
          <div className="bg-[#d4e2d5] border border-[#a8c3aa] rounded-xl p-5 space-y-3 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#1f5135] mx-auto" />
            <h3 className="text-base font-semibold text-[#14261c]">
              Demo Contribution Recorded
            </h3>
            <p className="text-xs text-[#344d3e]">
              Ledger code <span className="font-mono font-medium">{confirmedCode}</span> for ₹
              {amountInr.toLocaleString('en-IN')} has been logged in the campaign accountability ledger (Demo Mode).
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#14261c] text-white text-sm font-medium rounded-lg hover:bg-[#203b2c]"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#344d3e]">
                Select Demo Amount (INR)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {PRESET_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmountInr(amt);
                      setQrPayload(null);
                    }}
                    className={`py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                      amountInr === amt
                        ? 'bg-[#1f5135] text-white border-[#1f5135]'
                        : 'bg-white text-[#14261c] border-[#adc2af] hover:border-[#1f5135]'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={10}
                max={10000000}
                value={amountInr}
                onChange={(e) => {
                  setAmountInr(Number(e.target.value));
                  setQrPayload(null);
                }}
                className="w-full text-sm font-mono tabular-nums bg-white border border-[#adc2af] rounded-lg px-3 py-2"
              />
            </div>

            {!qrPayload ? (
              <button
                type="button"
                disabled={loadingQr}
                onClick={() => generateQr(amountInr)}
                className="w-full py-2.5 bg-[#1f5135] text-white text-sm font-medium rounded-lg hover:bg-[#163d27] disabled:opacity-50 transition-colors"
              >
                {loadingQr ? 'Generating Demo QR...' : 'Generate Demo UPI QR Code'}
              </button>
            ) : (
              <div className="border border-[#c7d7c8] rounded-xl p-5 flex flex-col items-center gap-3 bg-[#e2ebe2]">
                <div className="bg-white p-3 rounded-lg border border-[#c7d7c8]">
                  <QRCodeSVG value={qrPayload.upiUri} size={160} level="M" />
                </div>
                <div className="text-center space-y-1">
                  <p className="text-xs font-mono text-[#14261c]">{qrPayload.demoReferenceId}</p>
                  <p className="text-xs text-amber-800">{qrPayload.disclaimer}</p>
                </div>

                {!user ? (
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={handleSignIn}
                    className="w-full py-2.5 bg-[#14261c] text-white text-xs font-medium rounded-lg hover:bg-[#203b2c] disabled:opacity-50"
                  >
                    {authLoading ? 'Opening Google Sign-In...' : 'Sign in with Google to Log Demo Contribution'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={confirmDemoContribution}
                    className="w-full py-2.5 bg-[#1f5135] text-white text-sm font-medium rounded-lg hover:bg-[#163d27] disabled:opacity-50 transition-colors"
                  >
                    {confirming ? 'Recording Demo Pledge...' : 'Simulate Demo QR Confirmation'}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
