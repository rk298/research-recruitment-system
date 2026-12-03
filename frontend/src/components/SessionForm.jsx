import React, {useState} from 'react';
import {Plus} from 'lucide-react';
import ApiErrorMessage from './ApiErrorMessage';
import {formErrorsFrom, MAX_TARGET, SESSION_ERROR_FIELDS, todayString, validateSession} from '../utils/studies';

const blank = {sessionDate: '', sessionTime: '', sessionEndTime: '', capacity: ''};

const inputs = [
  ['sessionDate', 'Session date', 'date'],
  ['sessionTime', 'Start time', 'time'],
  ['sessionEndTime', 'End time', 'time'],
  ['capacity', 'Session capacity', 'number']
];

export default function SessionForm({onAdd}) {
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  function update(event) {
    const {name, value} = event.target;
    setValues((current) => ({...current, [name]: value}));
    setErrors((current) => ({...current, [name]: undefined}));
  }

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    setApiError(null);
    const nextErrors = validateSession(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSaving(true);
    try {
      await onAdd(values);
      setValues(blank);
      setMessage('Session added.');
    } catch (requestError) {
      const {fields, other} = formErrorsFrom(requestError, SESSION_ERROR_FIELDS);
      setErrors(fields);
      if (!Object.keys(fields).length || other.length) setApiError(requestError);
    } finally {
      setSaving(false);
    }
  }

  return <form className="session-form" noValidate onSubmit={submit} aria-labelledby="add-session-heading">
    <h3 id="add-session-heading">Add a session</h3>
    <ApiErrorMessage error={apiError} title="Session not added" />
    <div className="session-grid">{inputs.map(([name, label, type]) => <div className="field" key={name}>
      <label htmlFor={`new-${name}`}>{label}</label>
      <input
        id={`new-${name}`} name={name} type={type} value={values[name]} onChange={update} required
        min={type === 'date' ? todayString() : type === 'number' ? 1 : undefined} max={type === 'number' ? MAX_TARGET : undefined}
        aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `new-${name}-error` : undefined}
      />
      {errors[name] && <small className="error" id={`new-${name}-error`}>{errors[name]}</small>}
    </div>)}</div>
    <div className="session-form-actions">
      <button className="btn secondary" type="submit" disabled={saving}><Plus size={16} aria-hidden="true" />{saving ? 'Adding…' : 'Add session'}</button>
      <p className="status-message" role="status">{message}</p>
    </div>
  </form>;
}
