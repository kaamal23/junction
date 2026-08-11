<script lang="ts">
  import type { Message } from '$lib/core/types';

  let { message }: { message: Message } = $props();
</script>

<article class:user={message.role === 'user'}>
  <span class="role">{message.role}</span>
  {#each message.content as part, i (i)}
    {#if part.type === 'text'}
      <p>{part.text}</p>
    {:else}
      <img src={part.uri} alt="generated" loading="lazy" />
    {/if}
  {/each}
</article>

<style>
  article {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 10px 14px;
    max-width: 72ch;
  }
  article.user {
    align-self: flex-end;
    border-color: #2c3a52;
  }
  .role {
    color: var(--muted);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  p {
    margin: 6px 0 0;
    white-space: pre-wrap;
  }
  img {
    margin-top: 8px;
    max-width: 100%;
    border-radius: 8px;
    display: block;
  }
</style>
