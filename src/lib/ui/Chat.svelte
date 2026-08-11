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
      <div class="empty">
        <p>Welcome to Junction</p>
        <span>A unified AI client for text and image generation</span>
      </div>
    {/each}

    {#if app.progress !== null}
      <div class="progress"><div style:width="{Math.round(app.progress * 100)}%"></div></div>
    {/if}
  </div>

  <form onsubmit={submit}>
    <textarea
      bind:value={draft}
      rows="2"
      placeholder="Type a message..."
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
      <button type="submit" class="primary" disabled={!draft.trim()}>Send</button>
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
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    background: var(--bg-subtle);
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    max-width: 400px;
    margin: auto;
    text-align: center;
    gap: 8px;
  }
  .empty p {
    font-size: 18px;
    font-weight: 600;
    color: var(--text);
    margin: 0;
  }
  .empty span {
    font-size: 14px;
  }
  .progress {
    height: 3px;
    background: var(--line);
    border-radius: 2px;
    overflow: hidden;
    max-width: 400px;
    margin: 0 auto;
  }
  .progress div {
    height: 100%;
    background: var(--accent);
    transition: width 120ms linear;
  }
  form {
    display: flex;
    gap: 10px;
    padding: 16px;
    background: var(--bg);
    border-top: 1px solid var(--line);
  }
  textarea {
    resize: none;
    flex: 1;
  }
  form button {
    min-width: 70px;
  }
</style>
