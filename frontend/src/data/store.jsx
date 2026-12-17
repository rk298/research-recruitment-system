import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {applicants, initialStudies} from './mock';
import {mockMatchingApi} from './mockMatching';
import {matchingApi, studyApi, USE_MOCK} from '../services/api';
import {participantFromDjango, sessionToDjango, studyFromDjango, studyToDjango} from '../utils/studies';

const Store = createContext(null);
const STORE_KEY = 'kv6014-studies-demo-v1';

function readLocalStudies() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY));
    return Array.isArray(stored) ? stored : initialStudies;
  } catch {
    return initialStudies;
  }
}

function listFromResponse(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.results)) return response.results;
  if (Array.isArray(response?.data)) return response.data;
  return [];
}

// Demo mode: fictional studies saved in this browser's localStorage. Never sent to Django.
function useDemoData() {
  const [studies, setStudies] = useState(readLocalStudies);

  useEffect(() => {
    localStorage.setItem(STORE_KEY, JSON.stringify(studies));
  }, [studies]);

  async function addStudy(form) {
    const study = {...form, id: `demo-${Date.now()}`, status: 'Draft'};
    setStudies((current) => [study, ...current]);
    return {study, sessionError: null};
  }

  return {studies, items: applicants, busy: false, error: '', applicantsError: null, addStudy, addSession: null, matching: mockMatchingApi, mock: true};
}

// Live mode: Django responses only, held in memory and mapped for the existing pages.
function useLiveData() {
  const [rawStudies, setRawStudies] = useState([]);
  const [rawSessions, setRawSessions] = useState([]);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [applicantsError, setApplicantsError] = useState(null);

  const loadData = useCallback(() => {
    let active = true;
    const token = localStorage.getItem('token');
    const role = (localStorage.getItem('role') || '').toLowerCase();

    if (!token) {
      setRawStudies([]);
      setRawSessions([]);
      setItems([]);
      setError('');
      setApplicantsError(null);
      setBusy(false);
      return () => { active = false; };
    }

    setBusy(true);
    setError('');
    setApplicantsError(null);

    const isResearcherOrAdmin = role === 'researcher' || role === 'admin';

    // Each list loads independently so one authorization or network failure does not hide the others.
    Promise.allSettled([
      studyApi.list(),
      studyApi.sessions(),
      isResearcherOrAdmin ? studyApi.applicants() : Promise.resolve([]),
    ])
      .then(([studyResult, sessionResult, applicantResult]) => {
        if (!active) return;

        if (studyResult.status === 'fulfilled') {
          setRawStudies(listFromResponse(studyResult.value));
          setError('');
        } else {
          setRawStudies([]);
          if (isResearcherOrAdmin) {
            setError(studyResult.reason.message);G
          }
        }

        if (sessionResult.status === 'fulfilled') {
          setRawSessions(listFromResponse(sessionResult.value));
        } else if (studyResult.status === 'fulfilled' && isResearcherOrAdmin) {
          setError(`Study sessions could not be loaded: ${sessionResult.reason.message}`);
        }

        if (applicantResult.status === 'fulfilled') {
          setItems(listFromResponse(applicantResult.value).map(participantFromDjango));
          setApplicantsError(null);
        } else {
          setItems([]);
          if (isResearcherOrAdmin) {
            setApplicantsError(applicantResult.reason);
          }
        }
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    const cleanup = loadData();
    window.addEventListener('auth-changed', loadData);
    window.addEventListener('storage', loadData);
    return () => {
      cleanup();
      window.removeEventListener('auth-changed', loadData);
      window.removeEventListener('storage', loadData);
    };
  }, [loadData]);

  const studies = useMemo(() => rawStudies.map((study) => studyFromDjango(study, rawSessions)), [rawStudies, rawSessions]);

  async function addSession(studyId, form) {
    const session = await studyApi.createSession(sessionToDjango(form, studyId));
    setRawSessions((current) => [...current, session]);
    return session;
  }

  // Creates the study, then its first session. A session failure is returned rather than thrown,
  // because the study already exists in Django and the researcher can add the session later.
  async function addStudy(form) {
    const created = await studyApi.create(studyToDjango(form));
    setError('');
    setRawStudies((current) => [created, ...current]);
    let sessionError = null;
    try {
      await addSession(created.study_id, form);
    } catch (requestError) {
      sessionError = requestError;
    }
    return {study: studyFromDjango(created), sessionError};
  }

  return {studies, items, busy, error, applicantsError, refresh: loadData, addStudy, addSession, matching: matchingApi, mock: false};
}

// The mode is fixed at build time, so the same hook is always used.
const useStoreData = USE_MOCK ? useDemoData : useLiveData;

export function DataProvider({children}) {
  return <Store.Provider value={useStoreData()}>{children}</Store.Provider>;
}

export function useData() {
  const context = useContext(Store);
  if (!context) throw new Error('useData must be used within DataProvider.');
  return context;
}