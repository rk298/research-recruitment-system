export const initialStudies = [
  {id: 101, title: 'Digital Learning Experience', description: 'Understand how different experience groups use digital learning tools.', status: 'Active', target: 30, sessionDate: '2026-11-24', sessionTime: '10:00', eligibility: 'Age 18+, has used online learning platforms', beginner: 10, intermediate: 10, experienced: 10},
  {id: 102, title: 'Remote Collaboration Study', description: 'Research barriers to online team collaboration.', status: 'Recruiting', target: 20, sessionDate: '2026-11-27', sessionTime: '14:00', eligibility: 'Experience using video conferencing', beginner: 5, intermediate: 10, experienced: 5},
  {id: 103, title: 'Usability Feedback Session', description: 'Evaluate a research prototype.', status: 'Draft', target: 12, sessionDate: '2026-12-02', sessionTime: '11:00', eligibility: '18 years or older', beginner: 4, intermediate: 4, experienced: 4}
];

export const applicants = [
  {id: 1, name: 'Applicant A01', experience: 'Beginner', available: '2026-11-24', eligible: true, email: 'a01@example.test'},
  {id: 2, name: 'Applicant A02', experience: 'Intermediate', available: '2026-11-24', eligible: true, email: 'a02@example.test'},
  {id: 3, name: 'Applicant A03', experience: 'Experienced', available: '2026-11-24', eligible: true, email: 'a03@example.test'},
  {id: 4, name: 'Applicant A04', experience: 'Beginner', available: '2026-11-27', eligible: false, email: 'a04@example.test'},
  {id: 5, name: 'Applicant A05', experience: 'Intermediate', available: '2026-11-24', eligible: true, email: 'a05@example.test'},
  {id: 6, name: 'Applicant A06', experience: 'Intermediate', available: '2026-11-24', eligible: true, email: 'a06@example.test'},
  {id: 7, name: 'Applicant A07', experience: 'Intermediate', available: '2026-11-24', eligible: true, email: 'a07@example.test'},
  {id: 8, name: 'Applicant A08', experience: 'Beginner', available: '2026-11-24', eligible: true, email: 'a08@example.test'}
];

// Demo matching results live in mockMatching.js, shaped like the Django API responses.
