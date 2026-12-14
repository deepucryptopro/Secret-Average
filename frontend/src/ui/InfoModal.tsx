import { useEffect } from "react";
import { ArrowUpRight, Fingerprint, LockKeyhole, ShieldCheck, X } from "lucide-react";

export type InfoModalTab = "how" | "privacy";

interface InfoModalProps {
  openTab: InfoModalTab | null;
  contractAddress: string;
  onChangeTab: (tab: InfoModalTab) => void;
  onClose: () => void;
}

export function InfoModal({ openTab, contractAddress, onChangeTab, onClose }: InfoModalProps) {
  useEffect(() => {
    if (!openTab) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openTab, onClose]);

  if (!openTab) return null;

  const etherscanUrl = contractAddress ? `https://sepolia.etherscan.io/address/${contractAddress}` : null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-head">
          <div className="modal-tabs" role="tablist" aria-label="Game guide">
            <button
              type="button"
              role="tab"
              aria-selected={openTab === "how"}
              className={`modal-tab ${openTab === "how" ? "is-active" : ""}`}
              onClick={() => onChangeTab("how")}
            >
              How it works
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={openTab === "privacy"}
              className={`modal-tab ${openTab === "privacy" ? "is-active" : ""}`}
              onClick={() => onChangeTab("privacy")}
            >
              Privacy
            </button>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close guide">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {openTab === "how" ? (
          <div className="modal-body">
            <h2 id="info-modal-title" className="modal-title">
              How Secret Average works
            </h2>
            <p className="modal-text">
              Everyone picks a secret whole number from 0 to 100. The player whose guess lands closest to{" "}
              <strong>two-thirds of the group average</strong> wins.
            </p>
            <ol className="modal-steps">
              <li>
                <strong>Pick a number (0–100):</strong> Choose strategically. If players guess randomly around 50,
                two-thirds of the average starts near 33 — then drops lower as players think ahead.
              </li>
              <li>
                <strong>Encrypt in your browser:</strong> Zama’s FHEVM SDK encrypts your number locally before sending
                it to Sepolia.
              </li>
              <li>
                <strong>Invite or play solo vs bot:</strong> Share a room code for 2–8 players, or finish against the
                on-chain encrypted bot.
              </li>
              <li>
                <strong>Verified winner only:</strong> The contract ranks distances using{" "}
                <code className="mono-chip" translate="no">
                  Dᵢ = |3n·xᵢ − 2S|
                </code>{" "}
                on encrypted data. Ties go to the earliest submitter.
              </li>
            </ol>
          </div>
        ) : (
          <div className="modal-body">
            <h2 id="info-modal-title" className="modal-title">
              Built for verifiable secrecy
            </h2>
            <div className="modal-privacy-list">
              <div className="modal-privacy-item">
                <Fingerprint size={18} strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <strong>Client-side encryption</strong>
                  <p>Your guess never travels in plaintext — it is encrypted locally in your browser via Zama SDK.</p>
                </div>
              </div>
              <div className="modal-privacy-item">
                <LockKeyhole size={18} strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <strong>Hidden sum, average &amp; target</strong>
                  <p>
                    Individual guesses, the group sum, the average, and the 2/3 target stay permanently encrypted
                    on-chain.
                  </p>
                </div>
              </div>
              <div className="modal-privacy-item">
                <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <strong>KMS-signed proof</strong>
                  <p>
                    Only <code className="mono-chip" translate="no">winnerIndex</code> is decrypted, and the contract
                    verifies Zama KMS’s signature on-chain with{" "}
                    <code className="mono-chip" translate="no">FHE.checkSignatures(…)</code>.
                  </p>
                </div>
              </div>
            </div>
            {etherscanUrl && (
              <a className="modal-link" href={etherscanUrl} target="_blank" rel="noreferrer">
                <span>Inspect live Sepolia contract</span>
                <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
