// Runs once when the Next.js server starts.
export async function register() {
  // This exact check lets Next.js drop the Node-only import from the edge bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
