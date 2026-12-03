import React from 'react';

const hints = {
  auth: 'Researcher actions need a signed-in Django session. For local development, sign in at /admin/ through the Vite proxy as the researcher who owns the study; the backend does not yet provide a login endpoint for this frontend.',
  forbidden: 'Only the researcher who owns this study can make this change or view these results.',
  network: 'Check that Django is running and that VITE_API_BASE_URL (or the dev proxy target) points to it.'
};

export default function ApiErrorMessage({error, title}) {
  if (!error) return null;
  const fieldEntries = Object.entries(error.fieldErrors || {}).filter(([field]) => field !== 'non_field_errors');
  return <div className="alert" role="alert">
    {title && <strong>{title}: </strong>}{error.message}
    {fieldEntries.length > 1 && <ul className="alert-list">{fieldEntries.map(([field, message]) => <li key={field}>{field.replace(/_/g, ' ')}: {message}</li>)}</ul>}
    {hints[error.kind] && <p className="alert-hint">{hints[error.kind]}</p>}
  </div>;
}
