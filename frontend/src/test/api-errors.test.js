import {describe, expect, it} from 'vitest';
import {ApiError, messageFromData, toApiError} from '../services/apiErrors';

const response = (status, data) => ({response: {status, data}});

describe('toApiError', () => {
  it('treats 401 and DRF "credentials were not provided" 403 as sign-in problems', () => {
    expect(toApiError(response(401, {detail: 'Invalid username/password.'}))).toMatchObject({kind: 'auth', status: 401});
    expect(toApiError(response(403, {detail: 'Authentication credentials were not provided.'}))).toMatchObject({kind: 'auth', status: 403});
  });

  it('keeps the backend message for ownership 403 responses', () => {
    const error = toApiError(response(403, {detail: 'Only the study researcher can review matching results.'}));
    expect(error).toMatchObject({kind: 'forbidden', message: 'Only the study researcher can review matching results.'});
  });

  it('maps DRF validation errors, including field errors', () => {
    expect(toApiError(response(400, {detail: 'Only suggested allocations can be confirmed.'})).message).toBe('Only suggested allocations can be confirmed.');
    const fieldError = toApiError(response(400, {algorithm: ['"greedy" is not a valid choice.']}));
    expect(fieldError).toMatchObject({kind: 'validation', fieldErrors: {algorithm: '"greedy" is not a valid choice.'}});
    expect(fieldError.message).toBe('algorithm: "greedy" is not a valid choice.');
    expect(messageFromData({non_field_errors: ['At least one matching requirement must be supplied.']})).toBe('At least one matching requirement must be supplied.');
  });

  it('describes network failures, timeouts, 404 and server errors', () => {
    expect(toApiError(new Error('Network Error'))).toMatchObject({kind: 'network'});
    expect(toApiError({code: 'ECONNABORTED'}).message).toMatch(/too long/);
    expect(toApiError(response(404, {detail: 'Not found.'}))).toMatchObject({kind: 'not_found'});
    expect(toApiError(response(500, '<html>Server Error</html>'))).toMatchObject({kind: 'server', status: 500});
  });

  it('passes existing ApiError instances through unchanged', () => {
    const original = new ApiError('Already mapped', {kind: 'validation'});
    expect(toApiError(original)).toBe(original);
  });
});
