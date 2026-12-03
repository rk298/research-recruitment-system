import {describe, expect, it, vi} from 'vitest';
import {ApiError} from '../services/apiErrors';
import {
  criteriaFromText, describeCriteria, formErrorsFrom, localToIso, sessionFromDjango, sessionToDjango,
  STUDY_ERROR_FIELDS, studyFromDjango, studyToDjango, validateSession
} from '../utils/studies';

describe('Django study mapping', () => {
  it('turns each eligibility line into a Yes/No criterion with unique ids', () => {
    expect(criteriaFromText('I am 18 or older\n\n  I am 18 or older \nI live in the UK')).toEqual([
      {id: 'i-am-18-or-older', question: 'I am 18 or older', required_answer: true},
      {id: 'i-am-18-or-older-2', question: 'I am 18 or older', required_answer: true},
      {id: 'i-live-in-the-uk', question: 'I live in the UK', required_answer: true}
    ]);
  });

  it('maps the Create Study form onto Django Study and StudySession fields', () => {
    const form = {title: 'Fictional study', description: 'A fictional description.', eligibility: 'I am 18 or older', target: 4, beginner: 2, intermediate: 1, experienced: 1, sessionDate: '2099-12-15', sessionTime: '13:30', sessionEndTime: '14:30', capacity: '4'};

    expect(studyToDjango(form)).toEqual({
      title: 'Fictional study',
      description: 'A fictional description.',
      eligibility_criteria: [{id: 'i-am-18-or-older', question: 'I am 18 or older', required_answer: true}],
      total_participants: 4,
      experience_target: {beginner: 2, intermediate: 1, expert: 1}
    });
    expect(sessionToDjango(form, 7)).toEqual({
      study: 7,
      starts_at: new Date(2099, 11, 15, 13, 30).toISOString(),
      ends_at: new Date(2099, 11, 15, 14, 30).toISOString(),
      max_participants: 4
    });
  });

  it('maps Django studies and sessions back for display', () => {
    const startsAt = localToIso('2099-12-15', '13:30');
    const sessions = [
      {session_id: 4, study: 7, starts_at: localToIso('2099-12-20', '09:00'), ends_at: localToIso('2099-12-20', '10:00'), max_participants: 3},
      {session_id: 3, study: 7, starts_at: startsAt, ends_at: localToIso('2099-12-15', '14:30'), max_participants: 4},
      {session_id: 9, study: 8, starts_at: startsAt, ends_at: startsAt, max_participants: 1}
    ];
    const study = studyFromDjango({study_id: 7, title: 'Fictional', status: 'open', total_participants: 4, experience_target: {beginner: 2, expert: 2}, eligibility_criteria: {adult: true}}, sessions);

    expect(study).toMatchObject({id: 7, status: 'Open', target: 4, beginner: 2, intermediate: 0, experienced: 2, eligibility: 'adult (required answer: Yes)', sessionDate: '2099-12-15', sessionTime: '13:30'});
    expect(study.sessions.map((session) => session.id)).toEqual([3, 4]);
    expect(sessionFromDjango(sessions[1])).toMatchObject({date: '2099-12-15', start: '13:30', end: '14:30', capacity: 4});
    expect(describeCriteria([{question: 'Country', required: 'GB'}])).toBe('Country (required answer: GB)');
  });

  it('validates session times and capacity', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 16, 12, 0));
    expect(validateSession({sessionDate: '2026-11-15', sessionTime: '10:00', sessionEndTime: '09:00', capacity: '0'})).toEqual({
      sessionDate: 'Select today or a future date.',
      sessionEndTime: 'The end time must be after the start time.',
      capacity: 'Enter a whole number from 1 to 1000.'
    });
    expect(validateSession({sessionDate: '2026-11-16', sessionTime: '10:00', sessionEndTime: '11:00', capacity: '5'})).toEqual({});
    vi.useRealTimers();
  });

  it('places Django field errors on form fields and keeps the rest', () => {
    const error = new ApiError('Invalid', {kind: 'validation', fieldErrors: {experience_target: 'Quotas must add up to total_participants.', researcher: 'Not allowed.'}});
    expect(formErrorsFrom(error, STUDY_ERROR_FIELDS)).toEqual({
      fields: {allocation: 'Quotas must add up to total_participants.'},
      other: ['researcher: Not allowed.']
    });
  });
});
