// A positive marker match is necessary before completing an uncertain receipt.
// No match (or multiple matches) means unknown, not permission to re-create.
export function exactReceipt(items, bodyField, urlField, reference, validUrl) {
  if (!Array.isArray(items) || typeof reference !== "string" || !/^(?:[a-f0-9]{16}|[a-f0-9]{64})$/.test(reference)) return null;
  const marker = "Action reference: " + reference;
  const matches = items.filter(item => item && typeof item[bodyField] === "string" &&
    item[bodyField].split(/\r?\n/).includes(marker) &&
    typeof item[urlField] === "string" && validUrl(item[urlField]));
  return matches.length === 1 ? matches[0][urlField] : null;
}
