import React, { useCallback, useEffect, useMemo, useState } from 'react';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function ResearcherDashboard() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [studies, setStudies] = useState([]);
  const [selectedStudyId, setSelectedStudyId] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [openApplicant, setOpenApplicant] = useState(null);

  // Study creation form state (keep your existing fields + prototype criteria)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('');
  const [reward, setReward] = useState('');
  const [eligibilityCriteria, setEligibilityCriteria] = useState('');
  const [totalParticipants, setTotalParticipants] = useState('');
  const [experienceTarget, setExperienceTarget] = useState('');
  const [minAge, setMinAge] = useState('18');
  const [maxAge, setMaxAge] = useState('30');
  const [studyLocation, setStudyLocation] = useState('Any');

  // Filter state
  const [searchBox, setSearchBox] = useState('');
  const [locationFilter, setLocationFilter] = useState('Any');
  const [eligibilityFilter, setEligibilityFilter] = useState('All');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const token = localStorage.getItem('token');
  const role = (localStorage.getItem('role')|| '').toLowerCase();
  const isApproved = localStorage.getItem('is_approved');

  const authHeaders = useMemo(() => ({
    Authorization: `Token ${token}`,
    'Content-Type': 'application/json',
  }), [token]);

  const fetchStudies = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/studies/`, {
        headers: authHeaders,
      });
      const data = await response.json().catch(() => []);
      if (response.ok) {
        const list = Array.isArray(data) ? data : [];
        setStudies(list);
        if (list.length > 0 && selectedStudyId === null) {
          setSelectedStudyId(list[0].id ?? list[0].study_id);
        }
      } else {
        setError('Failed to load studies.');
      }
    } catch (err) {
      setError('Connection error while fetching studies.');
    }
  }, [authHeaders, selectedStudyId]);

  const fetchApplicantsAndAllocations = useCallback(async () => {
    try {
      const [appsRes, allocRes] = await Promise.all([
        fetch(`${API_BASE}/applications/`, { headers: authHeaders }),
        fetch(`${API_BASE}/allocations/`, { headers: authHeaders }),
      ]);

      if (appsRes.ok) {
        const appsData = await appsRes.json().catch(() => []);
        const normalized = (Array.isArray(appsData) ? appsData : []).map((item) => ({
          id: item.participant_id ?? item.participant?.id ?? item.id,
          name:
            item.participant_name ??
            item.participant?.name ??
            `Participant #${item.participant ?? item.id}`,
          age: item.age ?? item.participant?.age ?? 22,
          location: item.location ?? item.participant?.location ?? 'Any',
          availability: item.availability_summary ?? item.availability ?? 'Not specified',
          experience: item.experience ?? item.experience_level ?? 'Not specified',
          studyId: item.study ?? item.study_id ?? null,
        }));
        setApplicants(normalized);
      }

      if (allocRes.ok) {
        const allocData = await allocRes.json().catch(() => []);
        const activeAllocations = (Array.isArray(allocData) ? allocData : [])
          .filter((a) => a.status !== 'withdrawn')
          .map((a) => a.participant ?? a.participant_id)
          .filter(Boolean);
        setSelectedIds(activeAllocations);
      }
    } catch {
      // Optional endpoints; keep dashboard usable if no applications exist yet
    }
  }, [authHeaders]);

  useEffect(() => {
    if (role === 'researcher' && isApproved === 'true') {
      fetchStudies();
      fetchApplicantsAndAllocations();
    }
  }, [role, isApproved, fetchStudies, fetchApplicantsAndAllocations]);

  const currentStudy =
    studies.find((s) => (s.id ?? s.study_id) === selectedStudyId) || studies[0] || null;

  const isEligible = (person) => {
    if (!currentStudy) return true;
    const min = currentStudy.min_age ?? Number(minAge || 16);
    const max = currentStudy.max_age ?? Number(maxAge || 100);
    const loc = currentStudy.location || 'Any';
    const ageOk = Number(person.age) >= Number(min) && Number(person.age) <= Number(max);
    const locationOk = loc === 'Any' || person.location === loc;
    return ageOk && locationOk;
  };

  const handleCreateStudy = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (Number(minAge) > Number(maxAge)) {
      setError('Maximum age must be equal to or higher than minimum age.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/studies/`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title,
          description,
          duration_minutes: duration,
          reward_amount: reward,
          eligibility_criteria: eligibilityCriteria,
          total_participants: totalParticipants,
          experience_target: experienceTarget,
          min_age: Number(minAge),
          max_age: Number(maxAge),
          location: studyLocation,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setMessage('Study created successfully.');
        setTitle('');
        setDescription('');
        setDuration('');
        setReward('');
        setEligibilityCriteria('');
        setTotalParticipants('');
        setExperienceTarget('');
        const createdId = data.id ?? data.study_id;
        if (createdId) setSelectedStudyId(createdId);
        fetchStudies();
      } else {
        const errString =
          typeof data === 'object'
            ? Object.entries(data)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' | ')
            : 'Failed to create study.';
        setError(errString);
      }
    } catch {
      setError('Connection error during study creation.');
    }
  };

  const toggleSelected = async (personId) => {
    const isAlreadySelected = selectedIds.includes(personId);
    const studyId = currentStudy?.id ?? currentStudy?.study_id;

    if (isAlreadySelected) {
      setSelectedIds((prev) => prev.filter((id) => id !== personId));
      return;
    }

    setSelectedIds((prev) => [...prev, personId]);

    if (studyId) {
      try {
        await fetch(`${API_BASE}/allocations/`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            study: studyId,
            participant: personId,
            status: 'confirmed',
          }),
        });
      } catch {
        // Keep local selection state responsive
      }
    }
  };

  if (!token || role !== 'researcher' || isApproved !== 'true') {
    return (
      <main className="app-main">
        <div className="box">
          <h2>Access Restricted</h2>
          <p className="small-note">
            This dashboard is restricted to approved researcher accounts. If you have recently
            registered, please wait for admin approval.
          </p>
        </div>
      </main>
    );
  }

  const scopedApplicants = currentStudy
    ? applicants.filter(
        (person) =>
          !person.studyId || person.studyId === (currentStudy.id ?? currentStudy.study_id)
      )
    : applicants;

  const filteredApplicants = scopedApplicants.filter((person) => {
    const statusLabel = isEligible(person) ? 'Eligible' : 'Ineligible';
    return (
      person.name.toLowerCase().includes(searchBox.toLowerCase()) &&
      (locationFilter === 'Any' || person.location === locationFilter) &&
      (eligibilityFilter === 'All' || eligibilityFilter === statusLabel)
    );
  });

  const selectedPeople = scopedApplicants.filter((p) => selectedIds.includes(p.id));
  const eligibleCount = scopedApplicants.filter(isEligible).length;

  return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Helps researchers review applications and choose participants.</p>
        </div>
      </header>

      <nav className="app-nav" aria-label="Main menu">
        <button
          className={activeTab === 'dashboard' ? 'active' : ''}
          onClick={() => {
            setActiveTab('dashboard');
            setOpenApplicant(null);
          }}
        >
          Dashboard
        </button>
        <button
          className={activeTab === 'study' ? 'active' : ''}
          onClick={() => {
            setActiveTab('study');
            setOpenApplicant(null);
          }}
        >
          Create study
        </button>
        <button
          className={activeTab === 'applicants' ? 'active' : ''}
          onClick={() => {
            setActiveTab('applicants');
            setOpenApplicant(null);
          }}
        >
          Applicants
        </button>
        <button
          className={activeTab === 'selected' ? 'active' : ''}
          onClick={() => {
            setActiveTab('selected');
            setOpenApplicant(null);
          }}
        >
          Selected participants
        </button>
      </nav>

      <main className="app-main">
        {message && (
          <div className="box status good" role="status">
            {message}
          </div>
        )}
        {error && (
          <div className="box status bad" role="alert">
            {error}
          </div>
        )}

        {/* DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <section>
            <h2>Dashboard</h2>

            <div className="box">
              <p>Welcome, Researcher.</p>
              <p className="small-note">
                Use this page to get an overview of your studies and applicants.
              </p>
              <button
                className="btn primary"
                style={{ marginRight: '8px' }}
                onClick={() => setActiveTab('study')}
              >
                Create a study
              </button>
              <button className="btn" onClick={() => setActiveTab('applicants')}>
                View applicants
              </button>
            </div>

            <div className="stats">
              <div className="stat">
                Active studies
                <strong>{studies.length}</strong>
              </div>
              <div className="stat">
                Applicants
                <strong>{scopedApplicants.length}</strong>
              </div>
              <div className="stat">
                Meet criteria
                <strong>{eligibleCount}</strong>
              </div>
              <div className="stat">
                Selected
                <strong>{selectedPeople.length}</strong>
              </div>
            </div>

            {currentStudy ? (
              <div className="box">
                <h3>Current study</h3>
                {studies.length > 1 && (
                  <div className="field" style={{ maxWidth: '320px', marginBottom: '10px' }}>
                    <label htmlFor="activeStudySelect">Switch study</label>
                    <select
                      id="activeStudySelect"
                      value={currentStudy.id ?? currentStudy.study_id}
                      onChange={(e) => setSelectedStudyId(Number(e.target.value))}
                    >
                      {studies.map((s) => {
                        const sid = s.id ?? s.study_id;
                        return (
                          <option key={sid} value={sid}>
                            {s.title}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
                <p>
                  <strong>{currentStudy.title}</strong>
                </p>
                <p className="small-note">{currentStudy.description}</p>
                <p className="small-note">
                  Duration: {currentStudy.duration_minutes} mins | Reward: £
                  {currentStudy.reward_amount}
                </p>
              </div>
            ) : (
              <p className="empty">No studies posted yet.</p>
            )}
          </section>
        )}

        {/* CREATE STUDY TAB */}
        {activeTab === 'study' && (
          <section>
            <h2>Create a study</h2>

            <div className="box">
              <p className="small-note">
                Enter the study details and participant criteria.
              </p>

              <form onSubmit={handleCreateStudy}>
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="studyTitle">Study title</label>
                    <input
                      id="studyTitle"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="studyDuration">Duration (minutes)</label>
                    <input
                      id="studyDuration"
                      type="number"
                      min="1"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label htmlFor="studyDescription">Description</label>
                    <textarea
                      id="studyDescription"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label htmlFor="studyReward">Reward amount (£)</label>
                    <input
                      id="studyReward"
                      type="number"
                      step="0.01"
                      min="0"
                      value={reward}
                      onChange={(e) => setReward(e.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="totalParticipants">Total participants</label>
                    <input
                      id="totalParticipants"
                      type="number"
                      min="1"
                      value={totalParticipants}
                      onChange={(e) => setTotalParticipants(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label htmlFor="eligibilityCriteria">Eligibility criteria</label>
                    <input
                      id="eligibilityCriteria"
                      type="text"
                      value={eligibilityCriteria}
                      onChange={(e) => setEligibilityCriteria(e.target.value)}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="experienceTarget">Experience target</label>
                    <input
                      id="experienceTarget"
                      type="text"
                      value={experienceTarget}
                      onChange={(e) => setExperienceTarget(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="field">
                    <label htmlFor="minAge">Minimum age</label>
                    <input
                      id="minAge"
                      type="number"
                      min="16"
                      max="100"
                      value={minAge}
                      onChange={(e) => setMinAge(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="maxAge">Maximum age</label>
                    <input
                      id="maxAge"
                      type="number"
                      min="16"
                      max="100"
                      value={maxAge}
                      onChange={(e) => setMaxAge(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="studyLocation">Preferred location</label>
                    <select
                      id="studyLocation"
                      value={studyLocation}
                      onChange={(e) => setStudyLocation(e.target.value)}
                    >
                      <option>Any</option>
                      <option>London</option>
                      <option>Newcastle</option>
                      <option>Manchester</option>
                      <option>Durham</option>
                    </select>
                  </div>
                </div>

                <button className="btn primary" type="submit">
                  Publish Study
                </button>
              </form>
            </div>
          </section>
        )}

        {/* APPLICANTS TAB */}
        {activeTab === 'applicants' && (
          <section>
            <h2>Applicants</h2>

            <div className="box">
              <p className="small-note">
                Search applicants and filter by location or eligibility.
              </p>

              <div className="filters">
                <input
                  type="search"
                  placeholder="Search by name"
                  value={searchBox}
                  onChange={(e) => setSearchBox(e.target.value)}
                />

                <select
                  aria-label="Filter by location"
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                >
                  <option value="Any">All locations</option>
                  <option>London</option>
                  <option>Newcastle</option>
                  <option>Manchester</option>
                  <option>Durham</option>
                </select>

                <select
                  aria-label="Filter by eligibility"
                  value={eligibilityFilter}
                  onChange={(e) => setEligibilityFilter(e.target.value)}
                >
                  <option value="All">All applicants</option>
                  <option value="Eligible">Meets criteria</option>
                  <option value="Ineligible">Does not meet criteria</option>
                </select>
              </div>

              {filteredApplicants.length > 0 ? (
                <div className="table-wrap">
                  <table className="proto-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Age</th>
                        <th>Location</th>
                        <th>Availability</th>
                        <th>Eligibility</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApplicants.map((person) => {
                        const eligible = isEligible(person);
                        const chosen = selectedIds.includes(person.id);
                        return (
                          <tr key={person.id}>
                            <td>{person.name}</td>
                            <td>{person.age}</td>
                            <td>{person.location}</td>
                            <td>{person.availability}</td>
                            <td>
                              <span className={`status ${eligible ? 'good' : 'bad'}`}>
                                {eligible ? 'Meets criteria' : 'Does not meet criteria'}
                              </span>
                            </td>
                            <td>
                              <button
                                className="btn"
                                style={{ marginRight: '6px' }}
                                onClick={() => setOpenApplicant(person)}
                              >
                                View
                              </button>
                              {chosen && <span className="small-note">Selected</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="empty">No applicants match your search.</p>
              )}
            </div>

            {openApplicant && (
              <div className="box">
                <h3>Applicant profile</h3>
                <div className="profile-grid">
                  <div>
                    <p>
                      <strong>Name:</strong> {openApplicant.name}
                    </p>
                    <p>
                      <strong>Age:</strong> {openApplicant.age}
                    </p>
                    <p>
                      <strong>Location:</strong> {openApplicant.location}
                    </p>
                  </div>
                  <div>
                    <p>
                      <strong>Availability:</strong> {openApplicant.availability}
                    </p>
                    <p>
                      <strong>Experience:</strong> {openApplicant.experience}
                    </p>
                    <p>
                      <strong>Eligibility:</strong>{' '}
                      {isEligible(openApplicant) ? 'Meets criteria' : 'Does not meet criteria'}
                    </p>
                  </div>
                </div>

                <p className="small-note">
                  {isEligible(openApplicant)
                    ? 'This applicant meets the criteria currently configured for the study.'
                    : 'This applicant does not meet one or more criteria currently configured for the study.'}
                </p>

                <button
                  className="btn primary"
                  style={{ marginRight: '8px' }}
                  onClick={() => toggleSelected(openApplicant.id)}
                >
                  {selectedIds.includes(openApplicant.id)
                    ? 'Remove from selected'
                    : 'Select applicant'}
                </button>
                <button className="btn" onClick={() => setOpenApplicant(null)}>
                  Close profile
                </button>
              </div>
            )}
          </section>
        )}

        {/* SELECTED PARTICIPANTS TAB */}
        {activeTab === 'selected' && (
          <section>
            <h2>Selected participants</h2>

            <div className="box">
              <p className="small-note">
                Participants selected for allocation on this study.
              </p>

              {selectedPeople.length > 0 ? (
                <div className="table-wrap">
                  <table className="proto-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Age</th>
                        <th>Location</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedPeople.map((person) => (
                        <tr key={person.id}>
                          <td>{person.name}</td>
                          <td>{person.age}</td>
                          <td>{person.location}</td>
                          <td>
                            <button
                              className="btn"
                              onClick={() => toggleSelected(person.id)}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="empty">No participants have been selected yet.</p>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="app-footer">
        Research recruitment portal — researcher workspace.
      </footer>
    </div>
  );
}
