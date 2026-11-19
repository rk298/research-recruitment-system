import React, { useState } from 'react';
import { api, errorText, useMessage } from '../api.js';
import '../dev2.css';

const EMPTY = {
  title: '', description: '', criteria: '',
  beginner: '0', intermediate: '0', expert: '0',
  status: 'open',
  starts_at: '', ends_at: '', max_participants: '10', is_accessible: true,
};

// "question | answer" lines -> [{question, required_answer}]
function parseCriteria(text) {
  return text.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
    const [q, a] = line.split('|');
    return { question: (q || '').trim(), required_answer: (a || '').trim() };
  });
}

export default function CreateStudy() {
  const [msg, show] = useMessage();
  const [form, setForm] = useState(EMPTY);

  const set = (name) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  // Keep the running total in front of the researcher so the targets/total rule is obvious.
  const levels = {
    beginner: parseInt(form.beginner || 0, 10),
    intermediate: parseInt(form.intermediate || 0, 10),
    expert: parseInt(form.expert || 0, 10),
  };
  const total = levels.beginner + levels.intermediate + levels.expert;

  async function submit(e) {
    e.preventDefault();
    if (total < 1) { show('Add at least one participant to the targets.', 'err'); return; }

    const [ok, status, data] = await api('/api/studies/', 'POST', {
      title: form.title,
      description: form.description,
      eligibility_criteria: parseCriteria(form.criteria),
      total_participants: total,
      experience_target: levels,
      status: form.status,
    });
    if (!ok) { show(errorText(status, data), 'err'); return; }

    // If session times were filled in, create that session too.
    if (form.starts_at && form.ends_at) {
      const [sOk, sStatus, sData] = await api('/api/study-sessions/', 'POST', {
        study: data.study_id,
        starts_at: form.starts_at,
        ends_at: form.ends_at,
        max_participants: parseInt(form.max_participants, 10),
        is_accessible: form.is_accessible,
      });
      if (!sOk) {
        show('Study created, but the session was rejected: ' + errorText(sStatus, sData), 'err');
        return;
      }
    }
    show('Study "' + data.title + '" created.', 'ok');
    setForm(EMPTY);
  }

  return (
    <div className="dev2">
      <div className={'msg ' + msg.kind}>{msg.text}</div>
    <div className="card">
      <h2>Create a study</h2>
      <form id="studyForm" onSubmit={submit}>
        <label>Title</label>
        <input name="title" required maxLength={255} value={form.title} onChange={set('title')} />

        <label>Description</label>
        <textarea name="description" rows={3} required value={form.description} onChange={set('description')} />

        <label>Eligibility criteria <span className="muted">(one per line, as <code>question | required answer</code>)</span></label>
        <textarea name="criteria" rows={4} value={form.criteria} onChange={set('criteria')}
          placeholder={'Are you over 18? | yes\nDo you drive regularly? | yes'} />

        <label>Participants needed per experience level</label>
        <div style={{ display: 'flex', gap: '10px' }}>
          <div style={{ flex: 1 }}><span className="muted">Beginner</span><input type="number" name="beginner" min="0" value={form.beginner} onChange={set('beginner')} /></div>
          <div style={{ flex: 1 }}><span className="muted">Intermediate</span><input type="number" name="intermediate" min="0" value={form.intermediate} onChange={set('intermediate')} /></div>
          <div style={{ flex: 1 }}><span className="muted">Expert</span><input type="number" name="expert" min="0" value={form.expert} onChange={set('expert')} /></div>
        </div>
        <p className="muted">Total needed: <strong id="total">{total}</strong> &mdash; the targets must add up to this.</p>

        <label>Status</label>
        <select name="status" value={form.status} onChange={set('status')}>
          <option value="draft">Draft</option>
          <option value="open">Open (accepting applications)</option>
        </select>

        <hr style={{ margin: '18px 0', border: 0, borderTop: '1px solid #e4e7ec' }} />
        <p className="muted">Optionally add a first session now.</p>
        <label>Session start</label><input type="datetime-local" name="starts_at" value={form.starts_at} onChange={set('starts_at')} />
        <label>Session end</label><input type="datetime-local" name="ends_at" value={form.ends_at} onChange={set('ends_at')} />
        <label>Max participants in session</label><input type="number" name="max_participants" min="1" value={form.max_participants} onChange={set('max_participants')} />
        <label><input type="checkbox" name="is_accessible" checked={form.is_accessible} onChange={set('is_accessible')} /> Venue is step-free / accessible</label>

        <button type="submit">Create study</button>
      </form>
    </div>
    </div>
  );
}
