<script lang="ts">
  import type { Message } from '$lib/core/types';

  let { message }: { message: Message } = $props();
</script>

<article class:user={message.role === 'user'}>
  <header>
    <span class="role">{message.role}</span>
    {#if message.model}
      <span class="model">{message.model}</span>
    {/if}
  </header>
  {#each message.content as part, i (i)}
    {#if part.type === 'text'}
      <p>{part.text}</p>
    {:else if part.type === 'image'}
      <figure>
        <img src={part.uri} alt="generated" loading="lazy" />
      </figure>
    {/if}
  {/each}
</article>

<style>
  article {
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    padding: 14px 16px;
    max-width: 72ch;
    box-shadow: var(--shadow-sm);
  }
  article.user {
    align-self: flex-end;
    border-color: var(--accent);
    background: linear-gradient(135deg, #eff6ff 0%, #ffffff 100%);
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .role {
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .model {
    color: var(--text-secondary);
    font-size: 11px;
    font-weight: 500;
  }
  p {
    margin: 0;
    white-space: pre-wrap;
    line-height: 1.6;
  }
  figure {
    margin: 10px 0 0;
    padding: 0;
  }
  img {
    max-width: 100%;
    border-radius: var(--radius-md);
    display: block;
    border: 1px solid var(--line);
  }
</style>
