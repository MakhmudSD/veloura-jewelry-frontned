import { gql, useMutation, useQuery } from '@apollo/client';
import { useState } from 'react';
import withAdminLayout from '../../libs/components/layout/LayoutAdmin';

type Campaign = { code: string; label: string; opens: number; signins: number };
const LIST = gql`query DemoCampaigns { listDemoCampaigns { code label opens signins } }`;
const CREATE = gql`mutation CreateDemoCampaign($label: String!) { createDemoCampaign(label: $label) { code } }`;

function DemoEngagementPage() {
  const { data, error } = useQuery<{ listDemoCampaigns: Campaign[] }>(LIST, { fetchPolicy: 'network-only' });
  const [create, { loading }] = useMutation(CREATE, { refetchQueries: [LIST], awaitRefetchQueries: true });
  const [label, setLabel] = useState('');
  const [notice, setNotice] = useState('');
  return <section style={{ padding: 24 }}>
    <h1>Demo engagement</h1>
    <p>Links expire after 30 days. Opens and successful sign-ins are event counts, not unique people. Forwarded links count toward the original label.</p>
    <form onSubmit={async (event) => {
      event.preventDefault();
      try { await create({ variables: { label } }); setLabel(''); setNotice('Link created.'); }
      catch { setNotice('Could not create a link.'); }
    }}>
      <label>Application label (no names or email addresses) <input required value={label} maxLength={40} pattern="[a-z0-9][a-z0-9-]{0,39}" onChange={e => setLabel(e.target.value)} /></label>
      <button type="submit" disabled={loading}>Create link</button>
    </form>
    {error && <p>Demo engagement is unavailable.</p>}
    <p role="status">{notice}</p>
    <ul>{data?.listDemoCampaigns.map(i => <li key={i.code}>
      <b>{i.label}</b>: {i.opens} opens, {i.signins} successful sign-ins.{' '}
      <button type="button" onClick={() => {
        const url = new URL('/', window.location.origin);
        url.searchParams.set('demo', i.code);
        void navigator.clipboard.writeText(url.toString()).then(
          () => setNotice('Link copied.'), () => setNotice('Could not copy the link.'),
        );
      }}>Copy link</button>
    </li>)}</ul>
  </section>;
}
export default withAdminLayout(DemoEngagementPage);
