export function formatDate(value) {
  if (!value) return 'Not provided';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return String(value);
  const [, year, month, day] = match;
  return new Intl.DateTimeFormat(undefined, {dateStyle: 'medium'}).format(new Date(Number(year), Number(month) - 1, Number(day)));
}

export function displayValue(value, fallback = 'Not provided') {
  return value === null || value === undefined || value === '' ? fallback : value;
}

export function applicantName(applicant) {
  if (!applicant) return 'Unknown applicant';
  return applicant.name || applicant.fullName || applicant.full_name || `Applicant ${applicant.id}`;
}

export function formatDateTime(value) {
  if (!value) return 'Not provided';
  const text = String(value);
  const style = {dateStyle: 'medium', timeStyle: 'short'};
  // Django returns ISO 8601 with a zone (e.g. ...Z); let the browser convert it to local time.
  if (/T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(text)) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? text : new Intl.DateTimeFormat(undefined, style).format(date);
  }
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return formatDate(value);
  const [, year, month, day, hour, minute] = match;
  return new Intl.DateTimeFormat(undefined, style).format(new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)));
}

export function percentOf(value, total) {
  const number = Number(value);
  const whole = Number(total);
  if (!Number.isFinite(number) || !Number.isFinite(whole) || whole <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((number / whole) * 100)));
}
