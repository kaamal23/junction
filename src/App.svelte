<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '$lib/app-state.svelte';
  import Chat from '$lib/ui/Chat.svelte';
  import BackendManager from '$lib/ui/BackendManager.svelte';

  let tab = $state<'chat' | 'backends'>('chat');

  onMount(() => {
    void app.init();
  });
</script>

<div class="shell">
  <header>
    <div class="brand">
      <span class="logo">◈</span>
      <strong>Junction</strong>
    </div>
    <nav>
      <button class:active={tab === 'chat'} onclick={() => (tab = 'chat')}>Chat</button>
      <button class:active={tab === 'backends'} onclick={() => (tab = 'backends')}>Settings</button>
    </nav>
  </header>

  {#if app.error}
    <div class="error">
      <span class="error-icon">⚠</span>
      <span>{app.error}</span>
    </div>
  {/if}

  <main>
    {#if tab === 'chat'}
      <Chat />
    {:else}
      <BackendManager />
    {/if}
  </main>
</div>

<style>
  .shell {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--bg-subtle);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 16px;
    background: var(--bg);
    border-bottom: 1px solid var(--line);
    box-shadow: var(--shadow-sm);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
  }
  .logo {
    font-size: 18px;
    color: var(--accent);
  }
  nav {
    display: flex;
    gap: 6px;
  }
  nav button {
    font-size: 13px;
    padding: 6px 12px;
    background: transparent;
    border-color: transparent;
    box-shadow: none;
    color: var(--text-secondary);
  }
  nav button:hover:not(:disabled) {
    background: var(--bg-subtle);
    border-color: var(--line);
    color: var(--text);
  }
  nav button.active {
    background: var(--bg);
    border-color: var(--line-strong);
    color: var(--text);
    box-shadow: var(--shadow-sm);
  }
  main {
    flex: 1;
    min-height: 0;
    background: var(--bg);
  }
  .error {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #fef2f2;
    border-bottom: 1px solid #fecaca;
    padding: 10px 16px;
    font-size: 13px;
    color: var(--error);
  }
  .error-icon {
    font-size: 14px;
  }
</style>
