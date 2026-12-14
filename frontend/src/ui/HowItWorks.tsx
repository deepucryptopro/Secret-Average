export function HowItWorks() {
  return (
    <section className="guide-section" aria-labelledby="how-it-works-title">
      <h2 id="how-it-works-title" className="guide-title">
        How privacy holds
      </h2>
      <ol className="how-list">
        <li>
          <span className="how-num">1</span>
          <span>
            Your number (<span translate="no">0–100</span>) is encrypted locally in your browser before it ever leaves
            your device.
          </span>
        </li>
        <li>
          <span className="how-num">2</span>
          <span>
            Closest to 2/3 of the group average wins. Exact ties go to whoever submitted earlier.
          </span>
        </li>
        <li>
          <span className="how-num">3</span>
          <span>
            <strong>Why secrecy matters:</strong> if guesses were public, the last player could calculate the exact
            target and copy it.
          </span>
        </li>
      </ol>
    </section>
  );
}
