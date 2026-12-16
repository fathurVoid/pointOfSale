const TIMEZONE_LESS_PATTERN =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

function parseApiTimestamp(value) {
  const text = String(value ?? "").trim();

  if (!text) {
    return null;
  }

  // Laravel serialises timestamps without an offset. The application timezone
  // is UTC, so treat those values as UTC instead of browser-local time. Values
  // that already carry an offset are parsed as-is to avoid double conversion.
  const normalized = text.replace(" ", "T");
  const date = new Date(
    TIMEZONE_LESS_PATTERN.test(text) ? `${normalized}Z` : normalized,
  );

  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatCashierTimestamp(value, timeZone) {
  if (!value) {
    return "-";
  }

  const date = parseApiTimestamp(value);
  if (!date) {
    return String(value);
  }

  const options = {
    dateStyle: "medium",
    timeStyle: "short",
  };

  if (timeZone) {
    options.timeZone = timeZone;
  }

  return new Intl.DateTimeFormat("id-ID", options).format(date);
}
