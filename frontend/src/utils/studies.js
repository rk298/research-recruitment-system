// Mapping between the Create Study / session forms and the Django Study and StudySession
// models (research-recruitment-system/core/models.py). Live-mode only; demo mode keeps the
// original form fields in localStorage.
import {formatDate} from './format';
import {levelLabel} from './results';

export const MAX_TARGET = 1000;

const pad = (value) => String(value).padStart(2, '0');

function localDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localTime(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function todayString() {
  return localDate(new Date());
}

// Browser-local date and time -> ISO 8601 in UTC, which Django stores with USE_TZ = True.
export function localToIso(date, time) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute).toISOString();
}

function answerLabel(value) {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function describeCriteria(criteria) {
  if (Array.isArray(criteria)) {
    return criteria.map((item) => {
      const label = item?.question || item?.id || item?.key || 'Criterion';
      return `${label} (required answer: ${answerLabel(item?.required_answer ?? item?.required ?? item?.answer)})`;
    }).join('; ');
  }
  if (criteria && typeof criteria === 'object') {
    return Object.entries(criteria).map(([key, value]) => `${key.replace(/_/g, ' ')} (required answer: ${answerLabel(value)})`).join('; ');
  }
  return criteria ? String(criteria) : '';
}

// Each non-empty line of the eligibility text becomes a Yes/No question that participants
// must answer "Yes" to, using the list format accepted by docs/matching-api.md.
export function criteriaFromText(text) {
  const used = new Set();
  return text.split('\n').map((line) => line.trim()).filter(Boolean).map((question, index) => {
    const base = question.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || `criterion-${index + 1}`;
    let id = base;
    for (let suffix = 2; used.has(id); suffix += 1) id = `${base}-${suffix}`;
    used.add(id);
    return {id, question, required_answer: true};
  });
}

export function studyToDjango(form) {
  return {
    title: form.title,
    description: form.description,
    eligibility_criteria: criteriaFromText(form.eligibility),
    total_participants: form.target,
    experience_target: {beginner: form.beginner, intermediate: form.intermediate, expert: form.experienced}
  };
}

export function sessionToDjango(form, studyId) {
  return {
    study: studyId,
    starts_at: localToIso(form.sessionDate, form.sessionTime),
    ends_at: localToIso(form.sessionDate, form.sessionEndTime),
    max_participants: Number(form.capacity)
  };
}

export function sessionFromDjango(session) {
  const starts = new Date(session.starts_at);
  const ends = new Date(session.ends_at);
  const valid = !Number.isNaN(starts.getTime()) && !Number.isNaN(ends.getTime());
  return {
    id: session.session_id,
    study: session.study,
    date: valid ? localDate(starts) : '',
    start: valid ? localTime(starts) : '',
    end: valid ? localTime(ends) : '',
    endDate: valid ? localDate(ends) : '',
    capacity: session.max_participants
  };
}

// Demo studies store a single session directly on the study.
export function sessionsOf(study) {
  if (Array.isArray(study?.sessions)) return study.sessions;
  if (!study?.sessionDate) return [];
  return [{id: 'demo', date: study.sessionDate, start: study.sessionTime, end: study.sessionEndTime, endDate: study.sessionDate, capacity: study.capacity}];
}

export function describeSession(session) {
  return `${formatDate(session.date)}${session.start ? ` at ${session.start}` : ''}`;
}

// Maps a Django Study record (plus its sessions) onto the field names the study pages use.
export function studyFromDjango(study, allSessions = []) {
  if (!study || study.study_id === undefined) return study;
  const targets = study.experience_target || {};
  const sessions = allSessions
    .filter((session) => String(session.study) === String(study.study_id))
    .map(sessionFromDjango)
    .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  const first = sessions[0];
  return {
    ...study,
    id: study.study_id,
    status: study.status ? study.status.charAt(0).toUpperCase() + study.status.slice(1) : study.status,
    target: study.total_participants,
    eligibility: describeCriteria(study.eligibility_criteria),
    beginner: targets.beginner ?? 0,
    intermediate: targets.intermediate ?? 0,
    experienced: targets.expert ?? 0,
    sessions,
    sessionDate: first?.date,
    sessionTime: first?.start
  };
}

// Maps a Django Participant record onto the Applicants page fields.
export function participantFromDjango(participant) {
  if (!participant || participant.participant_id === undefined) return participant;
  return {...participant, id: participant.participant_id, experience: levelLabel(participant.level)};
}

const wholeNumber = (value, min, max) => {
  const number = Number(value);
  return value !== '' && Number.isInteger(number) && number >= min && number <= max;
};

// Shared by Create Study and the Add session form.
export function validateSession(values) {
  const errors = {};
  if (!values.sessionDate) errors.sessionDate = 'Select a session date.';
  else if (values.sessionDate < todayString()) errors.sessionDate = 'Select today or a future date.';
  if (!values.sessionTime) errors.sessionTime = 'Select a start time.';
  if (!values.sessionEndTime) errors.sessionEndTime = 'Select an end time.';
  else if (values.sessionTime && values.sessionEndTime <= values.sessionTime) errors.sessionEndTime = 'The end time must be after the start time.';
  if (!wholeNumber(values.capacity, 1, MAX_TARGET)) errors.capacity = `Enter a whole number from 1 to ${MAX_TARGET}.`;
  return errors;
}

export const STUDY_ERROR_FIELDS = {
  title: 'title',
  description: 'description',
  eligibility_criteria: 'eligibility',
  total_participants: 'target',
  experience_target: 'allocation'
};

export const SESSION_ERROR_FIELDS = {
  starts_at: 'sessionTime',
  ends_at: 'sessionEndTime',
  max_participants: 'capacity'
};

// Splits Django field errors into form-field messages and anything left over.
export function formErrorsFrom(apiError, fieldMap) {
  const fields = {};
  const other = [];
  Object.entries(apiError?.fieldErrors || {}).forEach(([key, message]) => {
    if (fieldMap[key]) fields[fieldMap[key]] = message;
    else other.push(key === 'non_field_errors' ? message : `${key.replace(/_/g, ' ')}: ${message}`);
  });
  return {fields, other};
}
