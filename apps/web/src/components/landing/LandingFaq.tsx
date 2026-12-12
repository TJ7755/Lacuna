const questions = [
  ['Is Lacuna free?', 'Yes. Lacuna is completely free and open source, with no subscription.'],
  [
    'Do I need an account?',
    'No. Your work stays on your device unless you choose to share it, use encrypted sync or turn on automatic marking. You can back it up to a file.',
  ],
  ['Can I bring my Anki decks?', 'Yes. Import an Anki .apkg file to bring your cards into Lacuna.'],
  [
    'Can I study offline?',
    'Yes. The desktop app allows you to study offline.Once the app and your material are on your device, you can study offline. Embedded online videos still need an internet connection.',
  ],
] as const;

export function LandingFaq() {
  return (
    <section className="landing-faq" aria-labelledby="landing-faq-title">
      <h2 id="landing-faq-title">Common questions</h2>
      <div>
        {questions.map(([question, answer]) => (
          <details key={question}>
            <summary data-press="none">
              {question}
              <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" fill="none">
                <path d="M4 10h12M10 4v12" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
