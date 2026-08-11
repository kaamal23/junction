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
  <div class="row">
    <h2>Backends</h2>
    <button onclick={scan} disabled={scanning}>{scanning ? 'Scanning...' : 'Scan LAN'}</button>
  </div>

  <ul>
    {#each app.backends as b (b.id)}
      <li>
        <strong>{b.label}</strong>
        <code>{b.kind}</code>
        <span>{b.baseUrl}</span>
      </li>
    {:else}
      <li class="muted">Nothing connected yet.</li>
    {/each}
  </ul>

  <form onsubmit={add}>
    <select bind:value={kind}>
      {#each kinds as k (k)}<option value={k}>{k}</option>{/each}
    </select>
    <input bind:value={baseUrl} placeholder="http://localhost:11434" />
    <input bind:value={label} placeholder="Label (optional)" />
    <input bind:value={apiKey} type="password" placeholder="API key (cloud only)" />
    <button type="submit">Add</button>
  </form>

  <p class="muted">
    Keys are held in the OS keychain on desktop and mobile. Nothing is sent anywhere except the
    endpoint you typed.
  </p>
</section>

<style>
  section {
    padding: 16px;
    max-width: 720px;
    display: grid;
    gap: 14px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  li {
    display: flex;
    gap: 10px;
    align-items: baseline;
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 10px 12px;
  }
  code {
    color: var(--accent);
    font-size: 12px;
  }
  li span {
    color: var(--muted);
    font-size: 12px;
    margin-left: auto;
  }
  form {
    display: grid;
    gap: 8px;
    grid-template-columns: repeat(2, 1fr);
  }
  .muted {
    color: var(--muted);
    font-size: 12px;
  }
</style>
