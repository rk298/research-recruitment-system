// Turns axios/Django REST Framework failures into one predictable error shape for the UI.

export class ApiError extends Error {
  constructor(message, {status = null, kind = 'unknown', fieldErrors = {}} = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind; // auth | forbidden | not_found | validation | network | server | unknown
    this.fieldErrors = fieldErrors;
  }
}

function asText(value) {
  if (Array.isArray(value)) return value.map(asText).join(' ');
  if (value && typeof value === 'object') return Object.values(value).map(asText).join(' ');
  return value === undefined || value === null ? '' : String(value);
}

// DRF returns {detail}, a list of messages, or {field: [messages]}.
export function messageFromData(data) {
  if (!data || typeof data === 'string') return '';
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data)) return asText(data);
  return Object.entries(data)
    .map(([field, value]) => (field === 'non_field_errors' ? asText(value) : `${field.replace(/_/g, ' ')}: ${asText(value)}`))
    .join(' ');
}

function fieldErrorsFrom(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.detail === 'string') return {};
  return Object.fromEntries(Object.entries(data).map(([field, value]) => [field, asText(value)]));
}

export function toApiError(error) {
  if (error instanceof ApiError) return error;

  if (!error?.response) {
    const timedOut = error?.code === 'ECONNABORTED';
    return new ApiError(
      timedOut ? 'The Django API took too long to respond.' : 'Could not reach the Django API. Check that the server is running and that the API address is correct.',
      {kind: 'network'}
    );
  }

  const {status, data} = error.response;
  const detail = messageFromData(data);

  if (status === 401 || (status === 403 && /credentials were not provided|not authenticated/i.test(detail))) {
    return new ApiError('You are not signed in to Django. Sign in as the study researcher and try again.', {status, kind: 'auth'});
  }
  if (status === 403) {
    return new ApiError(detail || 'You do not have permission to perform this action.', {status, kind: 'forbidden'});
  }
  if (status === 404) {
    return new ApiError(detail && detail !== 'Not found.' ? detail : 'The study or allocation was not found, or it is not visible to your account.', {status, kind: 'not_found'});
  }
  if (status === 400) {
    return new ApiError(detail || 'The request was not valid.', {status, kind: 'validation', fieldErrors: fieldErrorsFrom(data)});
  }
  if (status >= 500) {
    return new ApiError('The Django server reported an error. Try again later.', {status, kind: 'server'});
  }
  return new ApiError(detail || `Request failed with status ${status}.`, {status});
}
