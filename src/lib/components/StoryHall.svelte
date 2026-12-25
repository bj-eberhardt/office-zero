<script lang="ts">
  import { asset } from '$app/paths';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';

  export let language: Language;
  export let closing = false;
  export let paused = false;
  export let reduced = false;

  const backdrop = asset('story/office-hall.webp');
</script>

<div class="hall-view" aria-hidden="true">
  <div class="hall" class:closing class:paused class:reduced data-testid={closing ? 'outro-hall' : 'story-hall'}>
    <div class="artwork">
      <img class="backdrop" src={backdrop} width="1672" height="941" alt="" data-testid="story-hall-artwork" />
      <div class="lighting"></div>
      <div class="sign-mount">
        {#if closing}<div class="sign-mark"></div>{/if}
        <span class="sign" data-testid="story-hall-sign">{closing ? t(language, 'windDownOffice') : 'Office Zero'}</span>
      </div>
    </div>
  </div>
</div>

<style>
  .hall-view { position: absolute; inset: 0; overflow: hidden; pointer-events: none; container-type: size; }
  .hall {
    position: absolute; inset: 0; background: #26342b;
    animation: approach 2s cubic-bezier(.36,.02,.56,1) both;
  }
  .artwork {
    /* Fit the illustration and its overlays as one image in both scene formats. */
    position: absolute; top: 50%; left: 50%; translate: -50% -50%;
    width: max(100cqw, calc(100cqh * 1672 / 941)); aspect-ratio: 1672 / 941;
    container-type: inline-size; isolation: isolate;
  }
  .backdrop, .lighting { position: absolute; inset: 0; width: 100%; height: 100%; }
  .backdrop { display: block; filter: saturate(.86); }

  .lighting {
    mix-blend-mode: screen;
    background: radial-gradient(ellipse at 0% 40%, #91b7e748, transparent 65%);
  }
  .lighting::before {
    content: ''; position: absolute; inset: 18.1% 40% 73.6%;
    background: linear-gradient(100deg, #91c6ec7d, #d1e5ef20 78%);
  }
  .lighting::after {
    content: ''; position: absolute; inset: 81.9% 0 0;
    background: linear-gradient(110deg, #c0dcfd45, #d4e7fc14 65%, transparent 76%);
    clip-path: polygon(30% 0, 63% 0, 82% 100%, 21% 100%);
  }
  .closing { animation: pull-back 2.45s ease-out both; }
  .closing .backdrop { filter: brightness(.75) saturate(.82); }
  .closing .lighting {
    background: radial-gradient(ellipse at 51% 23%, #eb963e5c, transparent 47%);
  }
  .closing .lighting::before { background: linear-gradient(97deg, #cd742d56, #ffc066cf 59%, #dd874572); }
  .closing .lighting::after {
    inset: 0; clip-path: none;
    background: radial-gradient(ellipse 4% 5% at 58.8% 59%, #ffbf6466, transparent);
  }

  .sign-mount {
    position: absolute; top: 46.4%; left: 50%; translate: -50% -50%;
    width: 16%; aspect-ratio: 4.4;
  }
  .sign, .sign-mark { position: absolute; inset: 0; border-radius: .4cqw; }
  .sign {
    display: grid; place-items: center; padding: 0 7%; text-align: center;
    background: linear-gradient(115deg, #ebcd91, #d1a669 66%, #bd8f55);
    border: max(1px, .19cqw) solid #9a6f41; box-shadow: 0 .4cqw .65cqw #1d100bb0, inset 0 0 0 .14cqw #fff0bc7a;
    color: #332419; font: 700 2.42cqw/1 'DM Sans', system-ui, sans-serif;
  }
  .sign::before, .sign::after, .sign-mark::before, .sign-mark::after {
    content: ''; position: absolute; top: 50%; translate: 0 -50%;
    width: .44cqw; aspect-ratio: 1; border-radius: 50%; background: #6b4c32;
  }
  .sign::before, .sign-mark::before { left: 3.5%; }
  .sign::after, .sign-mark::after { right: 3.5%; }
  .sign-mark { background: #e7ae6d38; box-shadow: inset 0 0 .5cqw #f1b86d29; }
  .sign-mark::before, .sign-mark::after { background: #38241b; }
  .closing .sign {
    background: linear-gradient(115deg, #d4a970, #bb8852 66%, #a87949);
    font-size: 1.66cqw; line-height: 1.02; text-wrap: balance;
    animation: take-down .85s .42s ease-in-out both;
  }
  .paused, .paused .sign { animation-play-state: paused; }
  .reduced, .reduced .sign { animation: none; }
  @media (prefers-reduced-motion: reduce) { .hall, .hall .sign { animation: none !important; } }
  @keyframes approach { from { transform: scale(1); } to { transform: scale(2.4); } }
  @keyframes pull-back { from { transform: scale(1.95); } to { transform: scale(1.25); } }
  @keyframes take-down {
    28% { transform: translateY(-12%) rotate(-7deg); }
    60% { transform: translate(20%, 150%) rotate(9deg); }
    100% { transform: translate(62%, 460%) rotate(18deg); opacity: 0; }
  }
</style>
