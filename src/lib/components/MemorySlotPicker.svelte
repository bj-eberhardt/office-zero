<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { tick } from 'svelte';
  import { formatMemoryOperand } from '#lib/core/types';
  import type { Language, MemoryOperand } from '#lib/core/types';
  import { t } from '#lib/content/i18n';

  import { warehouseRows } from '#lib/content/warehouseGrid';
  let { slots, warehouseGrid, operand, label, language, allowIndirect, onSelect }: {
    warehouseGrid?: import('#lib/core/types').LevelDefinition['warehouseGrid'];
    slots: number[];
    operand?: MemoryOperand;
    label: string;
    language: Language;
    allowIndirect: boolean;
    onSelect: (operand: MemoryOperand) => void;
  } = $props();

  const pickerId = $props.id();
  let root: HTMLDivElement;
  let trigger: HTMLButtonElement;
  const rows = $derived(warehouseGrid ? warehouseRows(warehouseGrid) : []);
  let grid = $state<HTMLDivElement>();
  let open = $state(false);
  let below = $state(false);
  const indirect = $derived(typeof operand === 'object');
  const address = $derived(typeof operand === 'object' ? operand.slot : operand);
  let pickIndirect = $state(false);

  function close(restoreFocus = false) {
    open = false;
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  async function toggle() {
    if (open) {
      close();
      return;
    }

    below = false;
    pickIndirect = allowIndirect && indirect;
    open = true;
    await tick();
    if (!open || !grid) return;
    below = grid.getBoundingClientRect().top < 8;
    const option = grid.querySelector<HTMLButtonElement>('[data-address][aria-pressed="true"]')
      ?? grid.querySelector<HTMLButtonElement>('[data-address]');
    option?.focus({ preventScroll: true });
  }

  $effect(() => {
    if (!open) return;

    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !root.contains(event.target)) close();
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close(true);
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  });
</script>

<div class="operand-picker" bind:this={root} data-operand-picker>
  <button
    type="button"
    class="operand-trigger"
    bind:this={trigger}
    data-testid="instruction-operand"
    data-address={address}
    data-address-mode={indirect ? 'indirect' : 'direct'}
    aria-label={`${label} · ${allowIndirect ? t(language, indirect ? 'indirectAddress' : 'directAddress') + ' · ' : ''}${address ?? '—'}`}
    aria-expanded={open}
    aria-controls={open ? pickerId : undefined}
    disabled={slots.length === 0}
    onclick={toggle}
  >
    <span>{formatMemoryOperand(operand)}</span>
    <ChevronDown class="chevron" size={14} strokeWidth={2} aria-hidden="true" focusable="false" data-testid="operand-chevron" />
  </button>
  {#if open}
    <div
      class="slot-grid"
      class:below
      bind:this={grid}
      id={pickerId}
      role="group"
      aria-label={label}
      data-testid="memory-slot-picker"
    >
      {#if allowIndirect}
        <div class="address-modes" role="group" aria-label={t(language, 'addressMode')}>
          <button type="button" data-testid="address-mode-direct" aria-pressed={!pickIndirect} onclick={() => { pickIndirect = false; }}>{t(language, 'directAddress')}</button>
          <button type="button" data-testid="address-mode-indirect" aria-pressed={pickIndirect} onclick={() => { pickIndirect = true; }}>{t(language, 'indirectAddress')}</button>
        </div>
      {/if}
      <div class="slot-options" style:grid-template-columns={`repeat(${warehouseGrid?.columns ?? Math.min(slots.length, 3)}, 44px)`}>
        {#each slots as slot (slot)}
          {@const row = rows.findIndex(values => values.includes(slot))}
          <button
            style:grid-row={row >= 0 ? row + 1 : undefined}
            style:grid-column={row >= 0 ? rows[row].indexOf(slot) + 1 : undefined}
            type="button"
            data-testid={`memory-slot-${slot}`}
            data-address={slot}
            aria-pressed={slot === address && pickIndirect === indirect}
            onclick={() => {
              close(true);
              onSelect(pickIndirect ? { mode: 'indirect', slot } : slot);
            }}
          >{formatMemoryOperand(pickIndirect ? { mode: 'indirect', slot } : slot)}</button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .operand-picker { position: relative; flex: none; }
  .operand-trigger, .slot-grid button {
    color: var(--mint);
    background: #223331;
    border: 1px solid #46615b;
    border-radius: 5px;
    font: .85rem 'DM Mono', monospace;
    touch-action: manipulation;
  }
  .operand-trigger {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 14px;
    align-items: center;
    gap: 4px;
    width: 66px;
    min-height: 32px;
    padding: 0 7px;
    text-align: left;
    font-size: .8rem;
    line-height: 1;
  }
  .operand-trigger :global(.chevron) { display: block; opacity: .8; }
  .operand-trigger[aria-expanded='true'] :global(.chevron) { transform: rotate(180deg); }
  .slot-grid {
    position: absolute;
    z-index: 4;
    right: 0;
    bottom: calc(100% + 6px);
    display: grid;
    gap: 6px;
    padding: 7px;
    max-height: min(45dvh, 360px);
    overflow: auto;
    border: 1px solid #638878;
    border-radius: 9px;
    background: #192b29;
    box-shadow: 0 8px 26px rgb(5 13 13 / .6);
  }
  .slot-grid.below { top: calc(100% + 6px); bottom: auto; }
  .slot-options, .address-modes { display: grid; gap: 6px; justify-content: center; }
  .address-modes { grid-template-columns: repeat(2, 1fr); }
  .slot-grid button { display: grid; place-items: center; height: 44px; padding: 0; line-height: 1; }
  .address-modes button { padding: 0 6px; font-size: .73rem; }
  .slot-grid button[aria-pressed='true'] { color: #162123; background: var(--mint); }
  button:hover, button[aria-expanded='true'] { border-color: var(--mint); }
  button:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
  @media (pointer: coarse) {
    .operand-trigger { min-height: 44px; }
  }
</style>
