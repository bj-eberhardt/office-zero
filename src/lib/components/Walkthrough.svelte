<script module lang="ts">
  export type WalkthroughStep = 'orientation' | 'belts' | 'goal' | 'insert' | 'execute' | 'handoff';
</script>

<script lang="ts">
  import { tick, onMount } from 'svelte';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import { labelFor, t } from '#lib/content/i18n';
  import type { Language, LevelDefinition, OpCode } from '#lib/core/types';
  import StoryCharacter from './StoryCharacter.svelte';

  export let step: 'invite' | WalkthroughStep;
  export let scope: HTMLElement;
  export let language: Language;
  export let reducedMotion: boolean;
  export let level: LevelDefinition;
  export let command: OpCode | undefined;
  export let advanceDisabled = false;
  export let onNext: () => void;
  export let onSkip: () => void;

  const targets = {
    invite: ['objective'],
    orientation: ['objective'],
    belts: ['office', 'input-belt', 'output-belt'],
    goal: ['goal'],
    insert: ['workflow'],
    execute: ['step', 'office'],
    handoff: ['office'],
  };
  const margin = 12;
  let card: HTMLElement;
  let nextButton: HTMLButtonElement | undefined;
  let ready = false;
  let observed: HTMLElement[] = [];
  let observer: ResizeObserver;
  let removeTargetDescription: (() => void) | undefined;
  let frame = 0;
  let revision = 0;
  let spotlight: { left: number; top: number; width: number; height: number } | null = null;
  let belts: DOMRect[] = [];
  let cardPosition: { left: number; top: number } | null = null;
  let drag: { x: number; y: number; dx: number; dy: number; angle: number } | null = null;

  $: canAdvance = !command || (step !== 'insert' && step !== 'execute');
  $: goalValues = level.testCases[0].expectedOutput;
  $: commandLabel = command ? labelFor(command) : '';
  $: message = messageFor(step, level, command);
  $: if (ready && scope) void enterStep(step, scope, reducedMotion, command, level);

  onMount(() => {
    observer = new ResizeObserver(scheduleLayout);
    window.addEventListener('scroll', scheduleLayout, { capture: true, passive: true });
    window.addEventListener('resize', scheduleLayout);
    ready = true;
    return () => {
      revision += 1;
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeTargetDescription?.();
      window.removeEventListener('scroll', scheduleLayout, true);
      window.removeEventListener('resize', scheduleLayout);
    };
  });

  function scheduleLayout() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layout);
  }

  function messageFor(current: typeof step, assignment: LevelDefinition, practiceCommand: OpCode | undefined): Parameters<typeof t>[1] {
    switch (current) {
      case 'orientation': return assignment.order === 1 ? 'walkthrough.orientation' : 'walkthrough.assignment';
      case 'belts':
        if (!assignment.testCases[0].input.length) {
          return assignment.memorySlots.some((slot) => assignment.initialMemory?.[slot] !== undefined)
            ? 'walkthrough.memory' : 'walkthrough.emptyInput';
        }
        return assignment.environment === 'accounting' ? 'walkthrough.pneumaticPost' : 'walkthrough.belts';
      case 'goal': return assignment.testCases[0].expectedOutput.length ? 'walkthrough.goal' : 'walkthrough.emptyGoal';
      case 'insert':
        if (practiceCommand === 'input') return 'walkthrough.insert';
        if (practiceCommand === 'load') return 'walkthrough.insertLoad';
        return practiceCommand ? 'walkthrough.insertCommand' : 'walkthrough.workflow';
      case 'execute':
        if (practiceCommand === 'input') return 'walkthrough.execute';
        if (practiceCommand === 'load') return 'walkthrough.executeLoad';
        return practiceCommand ? 'walkthrough.executeCommand' : 'walkthrough.playback';
      default: return `walkthrough.${current}`;
    }
  }

  async function enterStep(current: typeof step, workspace: HTMLElement, reduce: boolean, practiceCommand: OpCode | undefined, assignment: LevelDefinition) {
    const entry = ++revision;
    await tick();
    if (entry !== revision) return;
    removeTargetDescription?.();
    removeTargetDescription = undefined;
    let anchors = targets[current];
    if (current === 'insert' && practiceCommand) anchors = [practiceCommand, ...anchors];
    if (current === 'belts' && (!assignment.testCases[0].input.length || assignment.environment === 'accounting')) anchors = ['office'];
    observed = anchors.flatMap((anchor) => {
      const element = workspace.querySelector<HTMLElement>(`[data-walkthrough-anchor="${anchor}"]`);
      return element ? [element] : [];
    });
    observer.disconnect();
    observer.observe(card);
    observer.observe(workspace);
    for (const element of observed) observer.observe(element);
    const anchor = observed[0];
    if (anchor && current !== 'invite') {
      const { top, bottom } = anchor.getBoundingClientRect();
      const narrow = window.innerWidth <= 760;
      const safeBottom = window.innerHeight - (narrow ? card.offsetHeight + 2 * margin : margin);
      if (top < margin || bottom > safeBottom) {
        anchor.scrollIntoView({ block: narrow ? 'start' : 'center', inline: 'nearest', behavior: reduce || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }
    }
    if (anchor && practiceCommand && (current === 'insert' || current === 'execute')) {
      const description = anchor.getAttribute('aria-describedby');
      anchor.setAttribute('aria-describedby', description ? `${description} walkthrough-message` : 'walkthrough-message');
      removeTargetDescription = () => {
        if (description) anchor.setAttribute('aria-describedby', description);
        else anchor.removeAttribute('aria-describedby');
      };
      anchor.focus({ preventScroll: true });
    } else nextButton?.focus({ preventScroll: true });
    layout();
  }

  function layout() {
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const narrow = width <= 760;
    const { width: cardWidth, height: cardHeight } = card.getBoundingClientRect();
    const rects = observed.map((element) => element.getBoundingClientRect());
    belts = step === 'belts' ? rects.slice(1) : [];
    const visible = rects.filter(({ width, height: size, top, bottom }) => width && size && bottom > 0 && top < height);
    if (visible.length) {
      const left = Math.max(0, Math.min(...visible.map((rect) => rect.left)) - 6);
      const right = Math.min(width, Math.max(...visible.map((rect) => rect.right)) + 6);
      const top = Math.max(0, Math.min(...visible.map((rect) => rect.top)) - 6);
      const bottom = Math.min(height, Math.max(...visible.map((rect) => rect.bottom)) + 6);
      spotlight = { left, top, width: right - left, height: bottom - top };

      const candidates = [
        { left: right + margin, top: top }, { left: left - cardWidth - margin, top: top },
        { left, top: bottom + margin }, { left, top: top - cardHeight - margin },
      ];
      const fit = candidates.find(({ left, top }) => left >= margin && top >= margin
        && left + cardWidth <= width - margin && top + cardHeight <= height - margin);
      cardPosition = narrow ? null : fit ?? {
        left: Math.max(margin, Math.min(left, width - cardWidth - margin)),
        top: top > height - bottom ? margin : Math.max(margin, height - cardHeight - margin),
      };
    } else {
      spotlight = null;
      cardPosition = null;
    }

    if (step === 'insert' && visible.length === 2) {
      const [input, workflow] = rects;
      const x = input.left + input.width / 2;
      const y = input.top + input.height / 2;
      const dx = workflow.left + workflow.width / 2 - x;
      const dy = workflow.top + Math.min(workflow.height / 2, 55) - y;
      drag = { x, y, dx, dy, angle: Math.atan2(dy, dx) - Math.PI / 2 };
    } else drag = null;
  }

  function dismissWithEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog:modal')) return;
    event.preventDefault();
    onSkip();
  }
</script>

<svelte:window on:keydown={dismissWithEscape} />

{#if spotlight}
  <div class="spotlight" data-testid="walkthrough-spotlight" aria-hidden="true" style:left={`${spotlight.left}px`} style:top={`${spotlight.top}px`}
    style:width={`${spotlight.width}px`} style:height={`${spotlight.height}px`}></div>
{/if}
{#each belts as belt}
  <div class="belt-outline" aria-hidden="true" style:left={`${belt.left}px`} style:top={`${belt.top}px`}
    style:width={`${belt.width}px`} style:height={`${belt.height}px`}></div>
{/each}
{#if drag}
  <div class="drag-guide" class:reduced={reducedMotion} aria-hidden="true" style:left={`${drag.x}px`} style:top={`${drag.y}px`}
    style:--drag-x={`${drag.dx}px`} style:--drag-y={`${drag.dy}px`} style:--drag-angle={`${drag.angle}rad`}>
    <span class="drag-chip">{commandLabel}</span>
    <span class="drag-arrow"><ArrowDown size={20} /></span>
  </div>
{/if}

<section class="walkthrough-card" class:anchored={cardPosition !== null} bind:this={card} aria-labelledby="walkthrough-title"
  data-testid={step === 'invite' ? 'walkthrough-invitation' : 'walkthrough'} data-step={step}
  style:left={cardPosition ? `${cardPosition.left}px` : undefined} style:top={cardPosition ? `${cardPosition.top}px` : undefined}>
  <div class="mara" aria-hidden="true">
    <StoryCharacter speaker="mara" reduced={reducedMotion} action={step === 'invite' ? 'greet' : 'point'} />
  </div>
  <div class="card-copy">
    <h2 id="walkthrough-title">{t(language, 'walkthrough.title')}</h2>
    <p id="walkthrough-message" data-testid="walkthrough-description" data-message-id={message} aria-live="polite">
      {#if step === 'execute' && command}{t(language, 'walkthrough.playback')}{' '}{/if}
      {t(language, message, { values: goalValues.join(' · '), command: commandLabel })}
    </p>
    {#if canAdvance}
      <div class="walkthrough-actions">
        {#if step === 'invite'}
          <button type="button" class="secondary-button" data-testid="walkthrough-skip" on:click={onSkip}>{t(language, 'walkthrough.decline')}</button>
        {/if}
        <button type="button" class="primary-button" bind:this={nextButton} aria-describedby="walkthrough-message" disabled={advanceDisabled}
          data-testid={step === 'invite' ? 'walkthrough-start' : 'walkthrough-next'} on:click={onNext}>
          {t(language, step === 'invite' ? 'walkthrough.start' : step === 'handoff' ? 'walkthrough.finish' : 'walkthrough.next')}
        </button>
      </div>
    {/if}
  </div>
</section>

<style>
  .spotlight { position: fixed; z-index: 20; pointer-events: none; border: 1px solid var(--gold); border-radius: 12px; box-shadow: 0 0 0 200vmax rgb(7 16 15 / .48); }
  .belt-outline { position: fixed; z-index: 20; pointer-events: none; border: 1px solid var(--gold); border-radius: 8px; }
  .walkthrough-card { position: fixed; z-index: 21; left: auto; right: 12px; top: auto; bottom: auto; inset-block-end: 12px; width: min(340px, calc(100vw - 24px)); display: grid; grid-template-columns: 42px minmax(0, 1fr); gap: 12px; padding: 14px; border: 1px solid var(--gold); border-radius: 12px; background: #192b29; box-shadow: 0 10px 32px #07100f99; color: var(--cream); }
  .walkthrough-card.anchored { right: auto; bottom: auto; }
  .mara { width: 42px; height: 68px; }
  h2 { margin: 0; font-size: 1rem; }
  p { min-height: 2lh; margin: 5px 0 10px; font-size: .88rem; line-height: 1.4; }
  .walkthrough-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .walkthrough-actions button { min-height: 36px; padding: 7px 9px; }
  .drag-guide { position: fixed; z-index: 21; pointer-events: none; }
  .drag-chip, .drag-arrow { display: block; position: absolute; left: 0; top: 0; }
  .drag-chip { border: 1px solid var(--gold); background: #23332c; border-radius: 6px; color: var(--gold); font: 500 .75rem 'DM Mono', monospace; padding: 5px 8px; animation: show-drag 1.55s ease-in-out 2 both; }
  .drag-arrow { display: none; color: var(--gold); transform: translate(calc(var(--drag-x) / 2), calc(var(--drag-y) / 2)) translate(-50%, -50%) rotate(var(--drag-angle)); }
  .reduced .drag-chip { display: none; }
  .reduced .drag-arrow { display: block; }
  @keyframes show-drag {
    0% { opacity: 0; transform: translate(-50%, -50%); }
    20% { opacity: .9; transform: translate(-50%, -50%); }
    78% { opacity: .9; transform: translate(var(--drag-x), var(--drag-y)) translate(-50%, -50%); }
    100% { opacity: 0; transform: translate(var(--drag-x), var(--drag-y)) translate(-50%, -50%); }
  }
  @media (max-width: 760px) { .walkthrough-card { left: 12px; width: auto; } }
  @media (prefers-reduced-motion: reduce) { .drag-chip { display: none; } .drag-arrow { display: block; } }
</style>
