// Every two hours this asks Cloudflare Pages to build the site again, which copies the latest vote totals into public/crowd.json.
// DEPLOY_HOOK is a secret address kept in Cloudflare. Anybody who has it can start a build, so it never goes in the repository.
export default {
  async scheduled(event, env) {
    if (!env.DEPLOY_HOOK) throw new Error('No DEPLOY_HOOK yet, so the vote totals only update when the site is built.');
    const r = await fetch(env.DEPLOY_HOOK, { method: 'POST' });
    if (!r.ok) throw new Error(`The build didn’t start: ${r.status}`);
  },
};
