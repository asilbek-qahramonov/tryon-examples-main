// Node-only startup work, loaded from instrumentation.ts.
import { startCreditAlertTimer } from "./lib/credit-alerts";

// Low-credit Telegram alerts, checked every 10 minutes.
startCreditAlertTimer();
