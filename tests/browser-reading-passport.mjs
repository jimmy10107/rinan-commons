// Compatibility entrypoint for the current two-stage reading artwork suite.
// Borrowing selects paper and stamps the title; a staff-received return adds
// botanical colour to that same sheet. Legacy artwork remains read-only.
if (!process.env.BOTANICAL_QA_OUTPUT && process.env.PASSPORT_QA_OUTPUT) {
  process.env.BOTANICAL_QA_OUTPUT = process.env.PASSPORT_QA_OUTPUT;
}
await import('./browser-botanical-studio.mjs');
