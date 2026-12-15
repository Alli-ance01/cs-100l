export function getFriendlyErrorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  const lower = raw.toLowerCase();

  if (lower.includes("auth/invalid-credential") || lower.includes("auth/wrong-password")) {
    return "Incorrect email or password. Please check your credentials and try again.";
  }
  if (lower.includes("auth/user-not-found")) {
    return "No Course Rep account found for that email address.";
  }
  if (lower.includes("auth/too-many-requests")) {
    return "Too many login attempts. Please wait a couple of minutes and try again.";
  }
  if (lower.includes("auth/network-request-failed") || lower.includes("failed to fetch")) {
    return "Network error — please check your internet connection and try again.";
  }
  if (lower.includes("permission-denied") || lower.includes("missing or insufficient permissions")) {
    return "Permission denied. Make sure you are signed in as an active Course Rep.";
  }
  if (lower.includes("auth/invalid-email")) {
    return "Please enter a valid email address.";
  }
  if (raw.trim()) {
    return raw.replace(/^Firebase:\s*/i, "").replace(/\s*\(auth\/[^)]+\)\.?$/i, "").trim();
  }
  return fallback;
}
