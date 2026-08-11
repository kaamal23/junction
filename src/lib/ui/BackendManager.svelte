<script lang="ts">
  import { app } from '$lib/app-state.svelte';

  let scanning = $state(false);
  let kind = $state('ollama');
  let baseUrl = $state('http://localhost:11434');
  let label = $state('');
  let apiKey = $state('');

  const kinds = app.registry.listAdapterKinds();

  async function scan() {
    scanning = true;
    try {
      await app.discover();
    } finally {
      scanning = false;
    }
  }

  async function add(e: Event) {
    e.preventDefault();
    await app.addBackend({
      id: `${kind}-${Date.now().toString(36)}`,
      label: label || kind,
      kind,
      baseUrl,
      apiKey: apiKey || undefined,
      enabled: true
    });
    label = '';
    apiKey = '';
  }
</script>

<section>
  <div class="header-row">
    <h2>Settings</h2>
    <button onclick={scan} disabled={scanning}>{scanning ? 'Scanning...' : 'Scan Network'}</button>
  </div>

  <div class="card">
    <h3>Connected Backends</h3>
    <ul>
      {#each app.backends as b (b.id)}
        <li>
          <div class="backend-info">
            <strong>{b.label}</strong>
            <code>{b.kind}</code>
            <span>{b.baseUrl}</span>
          </div>
        </li>
      {:else}
        <li class="muted">No backends connected. Use Scan Network or add manually below.</li>
      {/each}
    </ul>
  </div>

  <div class="card">
    <h3>Add Backend</h3>
    <form onsubmit={add}>
      <div class="form-group">
        <label for="kind">Backend Type</label>
        <select id="kind" bind:value={kind}>
          {#each kinds as k (k)}<option value={k}>{k}</option>{/each}
        </select>
      </div>
      <div class="form-group full-width">
        <label for="baseUrl">Base URL</label>
        <input id="baseUrl" bind:value={baseUrl} placeholder="http://localhost:11434" />
      </div>
      <div class="form-group">
        <label for="label">Label (optional)</label>
        <input id="label" bind:value={label} placeholder="My Ollama" />
      </div>
      <div class="form-group">
        <label for="apiKey">API Key (cloud only)</label>
        <input id="apiKey" bind:value={apiKey} type="password" placeholder="sk-..." />
      </div>
      <button type="submit" class="primary full-width">Add Backend</button>
    </form>
  </div>

  <p class="muted note">
    API keys are stored securely in your OS keychain. Keys are only sent to the endpoint you specify.
  </p>
</section>

<style>
  section {
    padding: 20px;
    max-width: 720px;
    margin: 0 auto;
    display: grid;
    gap: 20px;
  }
  .header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    color: var(--text);
  }
  h3 {
    margin: 0 0 14px;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
  }
  .card {
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    padding: 18px;
    box-shadow: var(--shadow-sm);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  li {
    display: flex;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    padding: 12px;
    background: var(--bg-subtle);
  }
  .backend-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .backend-info strong {
    font-size: 14px;
    color: var(--text);
  }
  .backend-info code {
    color: var(--accent);
    font-size: 11px;
    font-family: ui-monospace, SFMono-Regular, 'SF Mono', monospace;
  }
  .backend-info span {
    color: var(--text-muted);
    font-size: 12px;
  }
  li.muted {
    color: var(--text-muted);
    font-size: 13px;
    justify-content: center;
    padding: 20px;
  }
  form {
    display: grid;
    gap: 14px;
    grid-template-columns: 1fr 1fr;
  }
  .form-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .form-group.full-width {
    grid-column: 1 / -1;
  }
  label {
    font-size: 12px;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .full-width {
    grid-column: 1 / -1;
  }
  .muted.note {
    color: var(--text-muted);
    font-size: 12px;
    text-align: center;
    margin: 0;
  }
</style>
