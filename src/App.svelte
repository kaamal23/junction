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
    <strong>Junction</strong>
    <nav>
      <button class:active={tab === 'chat'} onclick={() => (tab = 'chat')}>Chat</button>
      <button class:active={tab === 'backends'} onclick={() => (tab = 'backends')}>Backends</button>
    </nav>
  </header>

  {#if app.error}
    <div class="error">{app.error}</div>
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
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--line);
  }
  nav {
    display: flex;
    gap: 6px;
  }
  nav button.active {
    border-color: var(--accent);
    color: var(--accent);
  }
  main {
    flex: 1;
    min-height: 0;
  }
  .error {
    background: #3a1d1d;
    border-bottom: 1px solid #6b2b2b;
    padding: 8px 14px;
    font-size: 13px;
  }
</style>
