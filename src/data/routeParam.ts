/** Route params come decoded already; a second decode threw URIError on a stray "%" (e.g. #/cwiczenia/%)
 *  and crashed the page instead of showing "not found" (found by a Codex review, 0.9.42). */
export function decodeParam(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}
