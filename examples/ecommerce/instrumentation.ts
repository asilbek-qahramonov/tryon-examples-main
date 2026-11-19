// Runs once when the Next.js server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Low-credit Telegram alerts, checked every 10 minutes.
  const { startCreditAlertTimer } = await import("./lib/credit-alerts");
  startCreditAlertTimer();
}
