<script lang="ts">
  import { app } from '$lib/app-state.svelte';
  import MessageView from './MessageView.svelte';

  let draft = $state('');
  let scroller = $state<HTMLElement | null>(null);

  async function submit(e: Event) {
    e.preventDefault();
    const text = draft;
    draft = '';
    await app.send(text);
  }

  // Pin to bottom while streaming, but only if the user hasn't scrolled up.
  $effect(() => {
    void app.messages.length;
    if (!scroller) return;
    const nearBottom =
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
    if (nearBottom) scroller.scrollTop = scroller.scrollHeight;
  });
</script>

<div class="chat">
  <div class="messages" bind:this={scroller}>
    {#each app.messages as message (message.id)}
      <MessageView {message} />
    {:else}
      <p class="empty">
        No backend? Head to <strong>Backends</strong> and hit Scan. Junction talks to whatever you
        already run.
      </p>
    {/each}

    {#if app.progress !== null}
      <div class="progress"><div style:width="{Math.round(app.progress * 100)}%"></div></div>
    {/if}
  </div>

  <form onsubmit={submit}>
    <textarea
      bind:value={draft}
      rows="2"
      placeholder="Message, or /image a rainy neon alley"
      onkeydown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          void submit(e);
        }
      }}
    ></textarea>
    {#if app.streaming}
      <button type="button" onclick={() => app.stop()}>Stop</button>
    {:else}
      <button type="submit" disabled={!draft.trim()}>Send</button>
    {/if}
  </form>
</div>

<style>
  .chat {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .messages {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .empty {
    color: var(--muted);
    max-width: 46ch;
    margin: auto;
    text-align: center;
  }
  .progress {
    height: 3px;
    background: var(--line);
    border-radius: 2px;
    overflow: hidden;
  }
  .progress div {
    height: 100%;
    background: var(--accent);
    transition: width 120ms linear;
  }
  form {
    display: flex;
    gap: 8px;
    padding: 12px;
    border-top: 1px solid var(--line);
  }
  textarea {
    resize: none;
  }
</style>
