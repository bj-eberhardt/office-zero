<script module lang="ts">
  const CONVEYOR_TOP = .16;
  const CONVEYOR_HEIGHT = .57;
  const NAMEPLATE_HEIGHT = .12;
  const ROLLER_HEIGHT = .04;
  export const CONVEYOR_ROLLER_END = CONVEYOR_TOP + CONVEYOR_HEIGHT * (NAMEPLATE_HEIGHT + (1 - NAMEPLATE_HEIGHT) * ROLLER_HEIGHT);
</script>

<script lang="ts">
  import type { PlaybackSpeed } from '#lib/playbackSpeed';

  export let lane: 'input' | 'output';
  export let center: string;
  export let transferCenter: string;
  export let transferLabel: string;
  export let active = false;
  export let reducedMotion = false;
  export let playbackSpeed: PlaybackSpeed = 1;

  let tread: HTMLDivElement;

  $: incoming = lane === 'input';
  $: if (tread) {
    for (const animation of tread.getAnimations()) animation.updatePlaybackRate(playbackSpeed);
  }
</script>

<div
  class="conveyor"
  class:incoming
  class:active
  class:reduced={reducedMotion}
  style:left={center}
  style:--transfer-center={transferCenter}
  style:--conveyor-top={CONVEYOR_TOP}
  style:--conveyor-height={CONVEYOR_HEIGHT}
  style:--nameplate-height={NAMEPLATE_HEIGHT}
  style:--roller-height={ROLLER_HEIGHT}
  data-testid={`${lane}-conveyor`}
  data-walkthrough-anchor={`${lane}-belt`}
  aria-hidden="true"
>
  <div class="nameplate">{incoming ? 'INPUT' : 'OUTPUT'}</div>
  <div class="housing">
    <div class="track"><div class="tread" bind:this={tread} data-testid="conveyor-tread"></div></div>
    <div class="rail left"></div>
    <div class="rail right"></div>
    <div class="roller top"></div>
    <div class="roller bottom"></div>
  </div>
  <div class="transfer-opening" data-testid={incoming ? 'input-pickup-opening' : 'output-dropoff-opening'}>
    <span class="transfer-guide">›</span>
    <span class="transfer-label">{transferLabel}</span>
  </div>
</div>

<style>
  .conveyor {
    position: absolute;
    top: calc(100% * var(--conveyor-top));
    width: var(--belt-width, 14.5%);
    height: calc(100% * var(--conveyor-height));
    transform: translateX(-50%);
    pointer-events: none;
    container-type: inline-size;
    --direction: -1;
    --signal: #8edbc3;
    --pitch: 22cqw;
    --feed-duration: .16s;
    --transfer-y: calc((var(--transfer-center) - 100% * var(--conveyor-top)) / var(--conveyor-height));
    --transfer-in-rail: calc((var(--transfer-y) - 100% * var(--nameplate-height)) / (1 - var(--nameplate-height)));
  }
  .incoming { --direction: 1; --signal: #ffca78; --feed-duration: .52s; }
  .nameplate {
    margin: 0 auto;
    width: 88%;
    height: calc(100% * var(--nameplate-height));
    display: grid;
    place-items: center;
    border: 1px solid #576364;
    border-bottom: 0;
    border-radius: 6px 6px 0 0;
    background: linear-gradient(#323e40, #192225);
    color: var(--signal);
    font: 800 clamp(9px, 12cqw, 18px) / 1 ui-monospace, monospace;
    letter-spacing: .1em;
  }
  .housing {
    position: relative;
    height: calc(100% * (1 - var(--nameplate-height)));
    padding: 0 13%;
    overflow: hidden;
    border: 1px solid #809093;
    border-radius: 8%;
    background: #222c30;
    box-shadow: 0 5px 0 #0b1115, 0 12px 25px #070d11b3, inset 0 0 0 2px #a5b3b34d;
    transition: border-color .2s, box-shadow .2s;
  }
  .active .housing {
    border-color: var(--signal);
    box-shadow: 0 5px 0 #0b1115, 0 0 20px color-mix(in srgb, var(--signal) 24%, transparent);
  }
  .track { position: relative; height: 100%; overflow: hidden; background: #273339; }
  .track::after {
    content: '';
    position: absolute;
    inset: 0;
    box-shadow: inset 0 10px 12px #080f14c9, inset 0 -7px 10px #080f14ad, inset 4px 0 9px #0e151b, inset -4px 0 9px #0e151b;
  }
  .tread {
    position: absolute;
    inset: calc(-1 * var(--pitch)) 0;
    background: repeating-linear-gradient(#a3b3b64d 0 1px, transparent 2px 78%, #12191cab 82% 100%),
      url('./sprites/conveyor-tread.png') repeat-y, linear-gradient(90deg, #32424a, #657680, #32424a);
    background-size: 100% var(--pitch), 100% var(--pitch), auto;
    animation: feed var(--feed-duration) linear infinite paused;
  }
  .active .tread { animation-play-state: running; }
  .rail {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 13%;
    background: url('./sprites/conveyor-rail.png') repeat-y, linear-gradient(90deg, #333d42, #95a4a8, #39464d);
    background-size: 100% 30cqw, auto;
    box-shadow: inset 0 0 0 1px #12191b80;
  }
  .left { left: 0; }
  .right { right: 0; transform: scaleX(-1); }
  .incoming .right, .conveyor:not(.incoming) .left {
    clip-path: polygon(evenodd,
      0 0, 100% 0, 100% 100%, 0 100%, 0 0,
      0 calc(var(--transfer-in-rail) - 8%), 100% calc(var(--transfer-in-rail) - 8%),
      100% calc(var(--transfer-in-rail) + 8%), 0 calc(var(--transfer-in-rail) + 8%),
      0 calc(var(--transfer-in-rail) - 8%)
    );
  }
  .transfer-opening {
    position: absolute;
    top: var(--transfer-y);
    left: -9%;
    width: 28%;
    height: 14%;
    transform: translateY(-50%);
    display: grid;
    place-items: center;
    background: linear-gradient(90deg, #172127, #303f44);
    border-block: 2px solid color-mix(in srgb, var(--signal) 68%, #344347);
    box-shadow: 5px 5px 8px #08101485, inset 0 3px 4px #0e171c;
    color: var(--signal);
    transition: color .2s, border-color .2s;
  }
  .incoming .transfer-opening {
    left: auto;
    right: -9%;
    background: linear-gradient(90deg, #303f44, #172127);
  }
  .active .transfer-opening {
    color: #f0fff8;
    border-color: var(--signal);
  }
  .transfer-guide { font: 800 24cqw / .8 ui-monospace, monospace; }
  .transfer-label {
    position: absolute;
    top: calc(100% + 8px);
    left: 50%;
    transform: translateX(-50%);
    color: var(--signal);
    font: 700 clamp(8px, 8cqw, 12px) / 1 ui-monospace, monospace;
    text-transform: uppercase;
    letter-spacing: .06em;
  }
  @container (max-width: 90px) { .transfer-label { display: none; } }
  .roller {
    position: absolute;
    left: 12%;
    right: 12%;
    height: calc(100% * var(--roller-height));
    background: linear-gradient(#131c20, #819091 42%, #3b494e 70%, #151d21);
  }
  .top { top: 0; }
  .bottom { bottom: 0; }
  .conveyor.reduced .tread { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) { .conveyor .tread { animation-play-state: paused; } }
  @keyframes feed { to { transform: translateY(calc(var(--pitch) * var(--direction))); } }
</style>
