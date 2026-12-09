/** True in development builds (bundlers replace process.env.NODE_ENV). */
export function isDev(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}
