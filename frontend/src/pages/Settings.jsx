import React from 'react';
import {useData} from '../data/store';

export default function Settings() {
  const {mock} = useData();
  return <>
    <div className="page-heading"><div><p className="eyebrow">PREFERENCES</p><h1>Settings</h1><p className="muted">Review the frontend’s current data connection.</p></div></div>
    <section className="panel"><h2>Data source</h2><dl className="details"><div><dt>Current mode</dt><dd>{mock ? 'Demonstration data' : 'Django API'}</dd></div><div><dt>Study persistence</dt><dd>{mock ? 'This browser only' : 'Django backend'}</dd></div><div><dt>Matching</dt><dd>{mock ? 'Static examples only' : 'Django response'}</dd></div></dl>{mock && <p className="notice settings-notice">To connect Django, configure confirmed API paths in the environment. No unconfirmed endpoint is called by this frontend.</p>}</section>
    <section className="panel"><h2>Account settings</h2><p className="muted">Account, authentication and notification settings are not available until their requirements and Django contracts are confirmed.</p></section>
  </>;
}
