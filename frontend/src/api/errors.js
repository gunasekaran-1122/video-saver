/**
 * Turn a DRF error response into a single readable sentence.
 * Handles {detail}, {error}, field arrays and nested validation objects.
 */
export function extractApiError(error, fallback = "Something went wrong. Please try again.") {
  const data = error?.response?.data;
  if (!data) return fallback;
  if (typeof data === "string") return data;
  if (data.detail) return data.detail;
  if (data.error) return data.error;

  const messages = [];
  for (const value of Object.values(data)) {
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (typeof item === "string") messages.push(item);
        else if (item && typeof item === "object") messages.push(...Object.values(item).flat());
      });
    } else if (typeof value === "string") {
      messages.push(value);
    }
  }
  return messages.filter(Boolean).join(" ") || fallback;
}
