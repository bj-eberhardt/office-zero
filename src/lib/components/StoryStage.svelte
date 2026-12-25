<script lang="ts">
  import { asset } from '$app/paths';
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import Volume2 from '@lucide/svelte/icons/volume-2';
  import VolumeX from '@lucide/svelte/icons/volume-x';
  import { onMount } from 'svelte';
  import { getAudioContext, unlockAudio } from '#lib/audio';
  import { speakers, type CampaignChapter, type StoryLine } from '#lib/content/campaign';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';
  import { createStoryVoicePlayer, readingTime } from '#lib/storyVoices';
  import type { MouthShape } from 'babble-engine';
  import StoryCharacter from './StoryCharacter.svelte';
  import StoryHall from './StoryHall.svelte';

  export let chapter: CampaignChapter;
  export let lines: StoryLine[];
  export let language: Language;
  export let prologue = false;
  export let reducedMotion = false;
  export let readFinalLine = false;
  export let pneumaticPost = false;
  export let storyVoicesEnabled: boolean;
  export let onStoryVoicesChange: (enabled: boolean) => void;
  export let onReady: () => void;

  const hallDuration = 2_000;
  let lineIndex = prologue ? -1 : 0;
  let paused = false;
  let finalLineRead = false;
  let hidden = false;
  let systemReduced = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let deadline = 0;
  let remaining = 0;
  let voicePlayer: ReturnType<typeof createStoryVoicePlayer> | undefined;
  let mouth: MouthShape = 'X';
  let pendingVoice = false;
  let voiceReady = false;
  let voiceActive = false;
  let voiceToggleLabel: 'storyVoices' | 'startStoryVoices';
  let calendarDate: Date | null = null;
  $: cast = [...new Set(lines.map(({ speaker }) => speaker))];
  $: line = lines[lineIndex];
  $: finished = lineIndex === lines.length - 1 && (!(prologue || readFinalLine) || finalLineRead);
  $: stopped = paused || hidden;
  $: pauseLabel = t(language, paused ? 'storyResume' : 'storyPause');
  $: voiceToggleLabel = storyVoicesEnabled && !voiceReady ? 'startStoryVoices' : 'storyVoices';
  $: if (voicePlayer && !storyVoicesEnabled) muteVoice();
  $: calendarMonth = calendarDate?.toLocaleDateString(language === 'de' ? 'de-DE' : 'en-GB', { month: 'short' });
  $: calendarDay = calendarDate?.getDate();
  $: calendarYear = calendarDate?.getFullYear();
  $: calendarIso = calendarDate
    ? `${calendarDate.getFullYear()}-${String(calendarDate.getMonth() + 1).padStart(2, '0')}-${String(calendarDate.getDate()).padStart(2, '0')}`
    : undefined;

  function requestFor(current: StoryLine) {
    return { lineId: current.id, speaker: current.speaker, language, text: current.text[language] };
  }

  function playCurrentVoice() {
    if (!storyVoicesEnabled || !voiceReady || paused || hidden || !voicePlayer) return;
    if (pendingVoice) {
      pendingVoice = false;
      voiceActive = true;
      void voicePlayer.play(requestFor(lines[lineIndex]));
      const next = lines[lineIndex + 1];
      if (next) void voicePlayer.preload(requestFor(next));
    } else if (voiceActive) voicePlayer.resume();
  }

  function interruptVoice() {
    pendingVoice = false;
    voicePlayer?.stop();
    voiceActive = false;
  }

  function muteVoice() {
    interruptVoice();
    if (remaining === 0) schedule();
  }

  function resumeBeat() {
    if (paused || hidden) return;
    playCurrentVoice();
    schedule();
  }

  function toggleStoryVoices() {
    if (storyVoicesEnabled && !voiceReady) {
      unlockAudio();
      return;
    }

    const enabled = !storyVoicesEnabled;
    onStoryVoicesChange(enabled);
    if (enabled) unlockAudio();
  }

  function stopTimer() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    remaining = Math.max(0, deadline - performance.now());
  }

  function schedule() {
    if (paused || hidden || finalLineRead || timer !== undefined) return;
    deadline = performance.now() + remaining;
    timer = setTimeout(() => {
      timer = undefined;
      remaining = 0;
      if (voiceActive) return;
      if (lineIndex === lines.length - 1) {
        interruptVoice();
        finishScene();
      } else {
        lineIndex++;
        prepareBeat();
      }
    }, remaining);
  }

  function prepareBeat() {
    interruptVoice();
    const currentLine = lines[lineIndex];
    remaining = currentLine ? readingTime(currentLine.text[language]) : hallDuration;
    pendingVoice = Boolean(currentLine && storyVoicesEnabled);
    if (!currentLine && storyVoicesEnabled && voicePlayer && lines[0]) {
      void voicePlayer.preload(requestFor(lines[0]));
    }
    playCurrentVoice();

    if (lineIndex === lines.length - 1 && !prologue && !readFinalLine) {
      finishScene();
      return;
    }
    schedule();
  }

  function finishScene() {
    finalLineRead = true;
    onReady();
  }

  function togglePause() {
    paused = !paused;
    if (paused) {
      voicePlayer?.pause();
      stopTimer();
    } else resumeBeat();
  }

  function actorX(speaker: StoryLine['speaker'], people: StoryLine['speaker'][]) {
    return `${50 + (people.indexOf(speaker) - (people.length - 1) / 2) * 25}%`;
  }

  onMount(() => {
    calendarDate = new Date();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function syncMotion() {
      systemReduced = motion.matches;
    }
    syncMotion();
    motion.addEventListener('change', syncMotion);
    const audio = getAudioContext();

    function voiceEnded() {
      voiceActive = false;
      stopTimer();
      remaining = Math.max(remaining, 200);
      schedule();
    }

    if (audio) {
      try {
        voicePlayer = createStoryVoicePlayer(audio, (shape) => { mouth = shape; }, voiceEnded);
      } catch (error) {
        console.warn('Story voices unavailable', error);
      }
    }

    function syncAudioState() {
      voiceReady = audio?.state === 'running';
      if (voiceReady) resumeBeat();
      else voicePlayer?.pause();
    }

    function syncVisibility() {
      hidden = document.hidden;
      if (hidden) {
        voicePlayer?.pause();
        stopTimer();
      } else resumeBeat();
    }

    hidden = document.hidden;
    syncAudioState();
    audio?.addEventListener('statechange', syncAudioState);
    document.addEventListener('visibilitychange', syncVisibility);
    prepareBeat();
    return () => {
      motion.removeEventListener('change', syncMotion);
      voicePlayer?.destroy();
      stopTimer();
      audio?.removeEventListener('statechange', syncAudioState);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  });
</script>

<section
  class="scene"
  class:stopped
  class:reduced={reducedMotion}
  style:--scene-accent={chapter.accent}
  data-testid="story-stage"
  data-phase={lineIndex < 0 ? 'hall' : 'dialogue'}
  data-chapter={chapter.id}
  data-finished={finished}
  data-paused={paused}
  aria-label={t(language, 'storyScene')}
>
  <div class="scene-picture" class:office-picture={lineIndex >= 0}>
    {#if lineIndex < 0}
      <StoryHall {language} paused={stopped} reduced={reducedMotion} />
    {:else}
      <div class="office-view" aria-hidden="true">
        <img class="office-background" src={asset('story/dialog-office.webp')} alt="" data-testid="story-office-background" />
        {#if pneumaticPost}
          <img class="pneumatic-post" src={asset('story/dialog-pneumatic-post.webp')} alt="" data-testid="story-pneumatic-post" />
          <img class="document-trays" src={asset('story/dialog-document-trays.webp')} alt="" data-testid="story-document-trays" />
        {:else}
          <img class="office-belt" src={asset('story/dialog-conveyor.webp')} alt="" data-testid="story-incoming-belt" />
          <img class="office-belt delivery" src={asset('story/dialog-conveyor.webp')} alt="" data-testid="story-outgoing-belt" />
        {/if}
        <div class="counter">
          <img class="counter-frame" src={asset('story/dialog-counter.webp')} alt="" data-testid="story-office-counter" />
          {#if line?.action !== 'handoff'}
            <img class="counter-prop" src={asset(`story/${chapter.motif}.png`)} alt="" />
          {/if}
        </div>
      </div>
      {#if calendarDate}
        <time class="office-calendar" datetime={calendarIso} data-testid="story-office-calendar">
          <span>{calendarMonth}</span><strong>{calendarDay}</strong><small>{calendarYear}</small>
        </time>
      {/if}
      {#each cast as speaker (speaker)}
        <div class="actor" style:--x={actorX(speaker, cast)} data-testid={`story-character-${speaker}`} aria-hidden="true">
          <StoryCharacter
            {speaker}
            mouth={line?.speaker === speaker && !reducedMotion && !systemReduced ? mouth : 'X'}
            speaking={line?.speaker === speaker}
            action={line?.speaker === speaker ? line.action : undefined}
            paused={stopped}
            reduced={reducedMotion}
          />
        </div>
      {/each}
      {#key line?.id}
        {#if line?.action === 'open-letter'}
          <div class="envelope" aria-hidden="true" data-testid="story-envelope"><span></span></div>
        {:else if line?.action === 'handoff' && lineIndex > 0}
          <img class="handoff-prop" style:--from={actorX(lines[lineIndex - 1].speaker, cast)} style:--to={actorX(line.speaker, cast)} src={asset(`story/${chapter.handoffProp ?? chapter.motif}.png`)} alt="" data-testid="story-handoff" />
        {/if}
      {/key}
    {/if}
    <div class="story-controls">
      {#if voicePlayer}
        <button
          type="button"
          class="story-control"
          data-testid="story-voice-toggle"
          aria-label={t(language, voiceToggleLabel)}
          aria-pressed={voiceToggleLabel === 'storyVoices' ? storyVoicesEnabled : undefined}
          title={t(language, voiceToggleLabel)}
          on:click={toggleStoryVoices}
        >
          {#if storyVoicesEnabled && voiceReady}
            <Volume2 size={17} aria-hidden="true" />
          {:else}
            <VolumeX size={17} aria-hidden="true" />
          {/if}
        </button>
      {/if}
      <button
        type="button"
        class="story-control pause"
        data-testid="story-pause"
        aria-label={pauseLabel}
        title={pauseLabel}
        disabled={finished && !voiceActive && !paused}
        on:click={togglePause}
      >
        {#if paused}
          <Play size={17} aria-hidden="true" data-testid="story-play-icon" />
        {:else}
          <Pause size={17} aria-hidden="true" data-testid="story-pause-icon" />
        {/if}
      </button>
    </div>
  </div>
  <div class="speech-region" aria-live="polite" aria-atomic="true">
    {#if line}
      {#key line.id}
        <p class="speech" style:--x={actorX(line.speaker, cast)} data-testid="story-line" data-speaker={line.speaker} data-line-id={line.id}>
          <strong>{speakers[line.speaker]}</strong>
          {line.text[language]}
        </p>
      {/key}
    {/if}
  </div>
</section>

<style>
  .scene {
    position: relative; isolation: isolate; overflow: hidden; margin-top: 12px;
    border: 1px solid #536858; border-radius: 12px; background: #192525; container-type: inline-size;
  }
  .scene-picture { position: relative; min-height: 248px; overflow: hidden; }
  .scene-picture.office-picture { width: 100%; aspect-ratio: 2.12; min-height: 184px; }
  .office-view { position: absolute; inset: 0; overflow: hidden; pointer-events: none; animation: fade-in .25s ease both; }
  .office-background { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; }
  .office-belt { position: absolute; bottom: 8%; left: -4%; width: 39%; height: 34%; filter: drop-shadow(0 6px 4px #14171370); }
  .office-belt.delivery { left: auto; right: -4%; transform: scaleX(-1); }
  .pneumatic-post {
    position: absolute; top: -3%; left: 17%; width: 12%; height: 57%; object-fit: contain; object-position: center top;
    filter: drop-shadow(3px 4px 3px #14211b96);
  }
  .document-trays {
    position: absolute; right: 13%; bottom: 22%; width: 14%; height: 35%; object-fit: contain; object-position: center bottom;
    filter: drop-shadow(0 5px 4px #14171370);
  }
  .counter { position: absolute; left: 34%; bottom: 18%; width: 32%; height: 25%; }
  .counter-frame { width: 100%; height: 100%; filter: drop-shadow(0 5px 4px #14171383); }
  .counter-prop { position: absolute; bottom: 60%; left: 29%; width: 42%; filter: drop-shadow(0 2px 2px #26201b82); }
  .office-calendar {
    position: absolute; left: 77%; top: max(18%, 50px); display: grid; width: clamp(32px, 7.3cqw, 58px); text-align: center;
    color: #372d23; background: #e8d5af; border: 1px solid #5e4d3b; border-radius: 3px;
    box-shadow: 2px 4px 6px #101a18a0, inset 0 -3px 0 #c9b58e; padding-bottom: 3px;
    font: 600 clamp(.47rem, 1.18cqw, .65rem)/1.4 'DM Mono', monospace;
    transform: translateX(-50%); pointer-events: none;
  }
  .office-calendar::before, .office-calendar::after {
    content: ''; position: absolute; top: -4px; width: 2px; height: 6px; border-radius: 2px;
    background: #cfb17e; box-shadow: 1px 1px #644b2e;
  }
  .office-calendar::before { left: 26%; }
  .office-calendar::after { right: 26%; }
  .office-calendar span { background: #814a39; color: #fff0cf; text-transform: uppercase; }
  .office-calendar strong { font: 700 clamp(.76rem, 2.8cqw, 1.5rem)/1.1 'DM Sans', system-ui, sans-serif; }
  .office-calendar small { font-size: .85em; }
  .actor { position: absolute; bottom: 10%; left: var(--x); width: clamp(44px, 13%, 104px); height: 49%; transform: translateX(-50%); }
  .envelope { position: absolute; left: 53%; bottom: 19%; width: 32px; height: 19px; border: 1px solid #a48b61; border-radius: 3px; background: #e6c286; }
  .envelope span { display: block; position: absolute; inset: 0 1px auto; height: 11px; background: #f6e2b4; clip-path: polygon(0 0,100% 0,50% 100%); transform-origin: top; animation: open-letter .65s ease both; }
  .handoff-prop { position: absolute; bottom: 20%; width: 54px; left: var(--to); transform: translateX(-50%); animation: pass .7s ease both; }
  .speech-region:not(:empty) { padding: 0 12px 12px; }
  .speech { position: relative; margin: 0; padding: 9px 12px; border: 1px solid #b69e6e; border-radius: 10px; background: #f8eaca; color: #223330; font-size: .88rem; line-height: 1.36; box-shadow: 0 4px 12px #10222170; animation: fade-in .2s ease both; }
  .speech::after { content: ''; position: absolute; left: calc(var(--x) - 6px); top: -7px; width: 12px; height: 12px; background: inherit; transform: rotate(45deg); border-left: 1px solid #b69e6e; border-top: 1px solid #b69e6e; }
  .speech strong { display: block; margin-bottom: 3px; color: #644831; }
  .story-controls { position: absolute; z-index: 1; top: 0; right: 0; display: flex; }
  .pause:disabled { display: none; }
  .stopped :is(.office-view, .envelope span, .handoff-prop, .speech) { animation-play-state: paused; }
  .reduced :is(.office-view, .envelope span, .handoff-prop, .speech) { animation: none; }
  .reduced .envelope span { transform: rotateX(155deg); }
  @media (prefers-reduced-motion: reduce) {
    .scene :is(.office-view, .envelope span, .handoff-prop, .speech) { animation: none !important; }
    .scene .envelope span { transform: rotateX(155deg); }
  }
  @container (max-width: 440px) {
    .scene-picture { min-height: 176px; }
    .scene-picture.office-picture { aspect-ratio: 1.75; }
    .counter-prop { left: 23%; width: 54%; }
    .office-calendar { left: 79%; }
  }
  @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes open-letter { to { transform: rotateX(155deg); } }
  @keyframes pass { from { left: var(--from); } to { left: var(--to); } }
</style>
