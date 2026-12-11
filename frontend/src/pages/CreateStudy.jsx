import React, {useRef, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {useData} from '../data/store';
import ApiErrorMessage from '../components/ApiErrorMessage';
import {formErrorsFrom, MAX_TARGET, STUDY_ERROR_FIELDS, todayString, validateSession} from '../utils/studies';

const blank = {title: '', description: '', eligibility: '', target: '', beginner: '0', intermediate: '0', experienced: '0', sessionDate: '', sessionTime: '', sessionEndTime: '', capacity: ''};
const groupFields = ['beginner', 'intermediate', 'experienced'];

export default function CreateStudy() {
  const [data, setData] = useState(blank);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState(null);
  const summaryRef = useRef(null);
  const {addStudy, mock} = useData();
  const navigate = useNavigate();

  function update(event) {
    const {name, value} = event.target;
    setData((previous) => ({...previous, [name]: value}));
    setErrors((previous) => ({...previous, [name]: undefined, allocation: undefined}));
  }

  function validate() {
    const next = {};
    if (!data.title.trim()) next.title = 'Enter a study title.';
    else if (data.title.trim().length < 3) next.title = 'Use at least 3 characters for the title.';
    if (!data.description.trim()) next.description = 'Enter a short study description.';
    else if (data.description.trim().length < 10) next.description = 'Use at least 10 characters for the description.';
    if (!data.eligibility.trim()) next.eligibility = 'Enter the eligibility criteria.';

    const target = Number(data.target);
    if (!Number.isInteger(target) || target < 1 || target > MAX_TARGET) next.target = `Enter a whole number from 1 to ${MAX_TARGET}.`;
    groupFields.forEach((key) => {
      const value = Number(data[key]);
      if (!Number.isInteger(value) || value < 0 || value > MAX_TARGET) next[key] = `Enter a whole number from 0 to ${MAX_TARGET}.`;
    });
    const allocationTotal = groupFields.reduce((total, key) => total + Number(data[key] || 0), 0);
    if (!next.target && !groupFields.some((key) => next[key]) && allocationTotal !== target) next.allocation = `Experience-level targets currently total ${allocationTotal}; they must total ${target}.`;
    return {...next, ...validateSession(data)};
  }

  function showErrors(nextErrors) {
    setErrors(nextErrors);
    requestAnimationFrame(() => summaryRef.current?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      showErrors(nextErrors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    setApiError(null);
    try {
      const {study, sessionError} = await addStudy({
        ...data,
        title: data.title.trim(),
        description: data.description.trim(),
        eligibility: data.eligibility.trim(),
        target: Number(data.target),
        beginner: Number(data.beginner),
        intermediate: Number(data.intermediate),
        experienced: Number(data.experienced),
        capacity: Number(data.capacity)
      });
      navigate(`/studies/${study.id}`, {state: sessionError ? {sessionError: sessionError.message} : undefined});
    } catch (requestError) {
      // Show Django's field errors next to the matching inputs; anything else goes in the alert.
      const {fields, other} = formErrorsFrom(requestError, STUDY_ERROR_FIELDS);
      if (Object.keys(fields).length) showErrors(fields);
      if (!Object.keys(fields).length || other.length) setApiError(requestError);
    } finally {
      setSubmitting(false);
    }
  }

  function field(name, label, {type = 'text', placeholder = '', maxLength, required = true, min, max, hint} = {}) {
    const describedBy = [hint && `${name}-hint`, errors[name] && `${name}-error`].filter(Boolean).join(' ') || undefined;
    const shared = {id: name, name, value: data[name], onChange: update, placeholder, required, maxLength, min, max, 'aria-label': label, 'aria-invalid': Boolean(errors[name]), 'aria-describedby': describedBy};
    return <div className="field">
      <label htmlFor={name}>{label}{required && <span className="required" aria-hidden="true"> *</span>}</label>
      {name === 'description' || name === 'eligibility' ? <textarea {...shared} rows={name === 'description' ? 4 : 3} /> : <input {...shared} type={type} />}
      {(hint || maxLength) && <small className="hint" id={hint ? `${name}-hint` : undefined}>{hint}{hint && maxLength ? ' ' : ''}{maxLength && `Maximum ${maxLength} characters.`}</small>}
      {errors[name] && <small className="error" id={`${name}-error`}>{errors[name]}</small>}
    </div>;
  }

  const canCreate =
    Boolean(localStorage.getItem('token')) &&
    (localStorage.getItem('role') || '').toLowerCase() === 'researcher' &&
    localStorage.getItem('is_approved') === 'true';

  const errorCount = Object.keys(errors).filter((key) => errors[key]).length;
  return <>
    <div className="page-heading"><div><p className="eyebrow">STUDY MANAGEMENT</p><h1>Create study</h1><p className="muted">Enter your study requirements, participant targets and first session.</p></div></div>
    <form className="panel form-panel" noValidate onSubmit={submit}>
      <p className="required-note"><span aria-hidden="true">*</span> Required fields</p>
      {!mock && !canCreate && <p className="notice">This study and its session will be saved to Django. You must be signed in as a researcher.</p>}
      {errorCount > 0 && <div ref={summaryRef} tabIndex="-1" role="alert" className="alert error-summary"><strong>Check the form</strong><p>{errorCount} {errorCount === 1 ? 'field needs' : 'fields need'} attention before this study can be created.</p></div>}
      <ApiErrorMessage error={apiError} title="Study not created" />
      {field('title', 'Study title', {placeholder: 'e.g. Digital Learning Experience', maxLength: 120})}
      {field('description', 'Description', {placeholder: 'What is this study about?', maxLength: 1000})}
      {field('eligibility', 'Eligibility criteria', {placeholder: 'e.g. I am 18 or older', maxLength: 1000, hint: 'One requirement per line. Each line becomes a Yes/No question that applicants must answer Yes to.'})}
      {field('target', 'Target participants', {type: 'number', min: 1, max: MAX_TARGET})}
      <fieldset className="field-group" aria-describedby={errors.allocation ? 'allocation-error' : 'allocation-help'}>
        <legend>Experience-level targets</legend>
        <p className="muted" id="allocation-help">The three groups must add up to the participant target.</p>
        <div className="three-cols">{field('beginner', 'Beginner', {type: 'number', min: 0, max: MAX_TARGET})}{field('intermediate', 'Intermediate', {type: 'number', min: 0, max: MAX_TARGET})}{field('experienced', 'Experienced', {type: 'number', min: 0, max: MAX_TARGET})}</div>
        {errors.allocation && <p className="error allocation-error" id="allocation-error">{errors.allocation}</p>}
      </fieldset>
      <fieldset className="field-group">
        <legend>First session</legend>
        <p className="muted">Matching needs at least one session. You can add more sessions from the study page.</p>
        <div className="two-cols">{field('sessionDate', 'Session date', {type: 'date', min: todayString()})}{field('capacity', 'Session capacity', {type: 'number', min: 1, max: MAX_TARGET, hint: 'Maximum participants in this session.'})}</div>
        <div className="two-cols">{field('sessionTime', 'Start time', {type: 'time'})}{field('sessionEndTime', 'End time', {type: 'time'})}</div>
      </fieldset>
      <div className="actions"><Link className="btn secondary" to="/studies">Cancel</Link><button className="btn primary" type="submit" disabled={submitting}>{submitting ? 'Creating…' : 'Create study'}</button></div>
    </form>
  </>;
}
