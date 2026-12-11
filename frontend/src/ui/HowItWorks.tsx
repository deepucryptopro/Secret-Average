export function HowItWorks() {
  return (
    <section className="card how-it-works" aria-label="How it works">
      <h2>How it works</h2>
      <ol className="how-list">
        <li>Pick a secret number from 0 to 100 — it is encrypted in your browser before leaving your device.</li>
        <li>The player closest to 2/3 of the group&apos;s average wins (ties go to whoever submitted earlier).</li>
        <li>
          <strong>Why encryption matters:</strong> if guesses were public, the last player could read everyone else&apos;s
          numbers and calculate the winning answer.
        </li>
      </ol>
    </section>
  );
}
