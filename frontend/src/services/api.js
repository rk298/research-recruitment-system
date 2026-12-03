import axios from 'axios';
import {ApiError, toApiError} from './apiErrors';

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

// '/api' uses the Vite dev proxy (see vite.config.js). A full URL such as
// http://localhost:8000/api works directly because Django allows credentialed CORS and
// trusts CSRF from http://localhost:5173 and http://127.0.0.1:5173.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  // Django REST Framework uses session authentication; the browser sends the session cookie.
  withCredentials: true,
  // Django's CSRF cookie/header names for unsafe (POST/PATCH) requests. withXSRFToken also
  // sends the header on direct cross-origin calls; this client only talks to the Django API.
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
  withXSRFToken: true,
  headers: {'Content-Type': 'application/json', Accept: 'application/json'}
});

api.interceptors.response.use((response) => {
  // An HTML page usually means the request reached the frontend server instead of Django.
  if (typeof response.data === 'string' && response.data.trim().startsWith('<')) {
    return Promise.reject(new ApiError('The API address returned a web page instead of JSON. Check VITE_API_BASE_URL or the dev proxy.', {kind: 'network'}));
  }
  return response;
}, (error) => Promise.reject(toApiError(error)));

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Token ${token}`;
  return config;
});

const body = (request) => request.then((response) => response.data);
const part = (value) => encodeURIComponent(value);

// Routes from the Django router in research-recruitment-system/core/urls.py.
export const studyApi = {
  list: () => body(api.get('/studies/')),
  create: (data) => body(api.post('/studies/', data)),
  get: (id) => body(api.get(`/studies/${part(id)}/`)),
  // Session reads are public; creating one requires the signed-in study owner.
  sessions: () => body(api.get('/study-sessions/')),
  createSession: (data) => body(api.post('/study-sessions/', data)),
  // Requires sign-in; returns only participants who applied to the researcher's studies.
  applicants: () => body(api.get('/participants/'))
};

// Matching and allocation-review endpoints documented in docs/matching-api.md.
export const matchingApi = {
  run: (studyId, algorithm) => body(api.post(`/studies/${part(studyId)}/matching/run/`, {algorithm})),
  results: (studyId) => body(api.get(`/studies/${part(studyId)}/matching/results/`)),
  compare: (studyId) => body(api.get(`/studies/${part(studyId)}/matching/compare/`)),
  history: (studyId) => body(api.get(`/studies/${part(studyId)}/matching/history/`)),
  allocations: () => body(api.get('/allocations/')),
  confirm: (allocationId) => body(api.post(`/allocations/${part(allocationId)}/confirm/`)),
  reject: (allocationId) => body(api.post(`/allocations/${part(allocationId)}/reject/`)),
  withdraw: (allocationId) => body(api.post(`/allocations/${part(allocationId)}/withdraw/`))
};
