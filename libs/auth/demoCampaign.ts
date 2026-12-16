const pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let campaign: string | undefined;

export function captureDemoCampaign() {
  try {
    const url = new URL(window.location.href);
    const id = url.searchParams.get('demo');
    if (!id || !pattern.test(id)) return undefined;
    campaign = id;
    url.searchParams.delete('demo');
    window.history.replaceState(window.history.state, '', url);
    return id;
  } catch {
    return undefined;
  }
}

export function demoSignInContext() {
  return campaign ? { headers: { 'X-Demo-Campaign': campaign } } : {};
}
