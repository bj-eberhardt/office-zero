<script lang="ts">
  import type { StoryLine, StorySpeaker } from '#lib/content/campaign';

  export let speaker: StorySpeaker;
  import type { MouthShape } from 'babble-engine';
  export let mouth: MouthShape = 'X';
  export let speaking = false;
  export let action: StoryLine['action'] = undefined;
  export let paused = false;
  export let reduced = false;
  export let walking = false;
  export let smiling = false;

  const props = { mara: 'mail-satchel', toni: 'ledger', ruth: 'file-folder' } as const;
</script>

<div class="figure" class:speaking class:paused class:reduced class:walking class:smiling data-character={speaker} data-action={action}>
  <span class="shadow"></span>
  <span class="leg left-leg"></span>
  <span class="leg right-leg"></span>
  <span class="boot left-boot"></span>
  <span class="boot right-boot"></span>

  <div class="torso">
    <span class="neck"></span>
    <span class="shirt"></span>
    <span class="seam"></span>
    <span class="pocket"></span>
    <span class="detail"></span>
  </div>
  <span class="arm left-arm"></span>
  {#key action}
    <span class="arm right-arm"></span>
  {/key}
  <span class="prop" data-testid="character-prop" data-prop={props[speaker]}></span>

  <div class="head">
    <span class="hair-back"></span>
    <span class="ear left-ear"></span>
    <span class="ear right-ear"></span>
    <div class="face">
      <span class="brows"></span>
      <div class="eyes" data-testid="character-eyes">
        <span class="eye"></span>
        <span class="eye"></span>
      </div>
      <span class="nose"></span>
      <span class="mouth" data-mouth={mouth}></span>
      {#if speaker !== 'mara'}
        <span class="glasses"></span>
      {/if}
    </div>
    <span class="hair-front"></span>
  </div>
</div>

<style>
  .figure {
    position: relative; width: 100%; height: 100%; isolation: isolate;
    --coat: #c97b4c; --coat-light: #df9b64; --coat-shadow: #85513b;
    --skin: #ecb785; --skin-shadow: #aa674e; --hair: #50352e; --hair-light: #8d5540;
    --pants: #334940; --shirt: #ead9b5; --blink-delay: 0s; --stride-duration: .62s;
    animation: arrive .48s ease-out both;
  }
  .figure[data-character='toni'] {
    --coat: #4b817b; --coat-light: #72a69c; --coat-shadow: #345754;
    --skin: #ba8866; --skin-shadow: #7d503e; --hair: #28282d; --hair-light: #50454b;
    --pants: #3c3b4e; --shirt: #d4dfca; --blink-delay: -1.4s; --stride-duration: .67s;
  }
  .figure[data-character='ruth'] {
    --coat: #916077; --coat-light: #b78191; --coat-shadow: #5e4054;
    --skin: #dfae92; --skin-shadow: #a76e63; --hair: #a4a8a0; --hair-light: #ded8c4;
    --pants: #4b3b48; --shirt: #e6ca82; --blink-delay: -2.7s; --stride-duration: .72s;
  }
  span, .torso, .head, .face, .eyes { position: absolute; display: block; }
  .shadow { inset: auto 0 0; height: 12%; border-radius: 50%; background: #101c1a8c; filter: blur(1px); }
  .leg { bottom: 8%; width: 14%; height: 24%; border-radius: 4px; background: linear-gradient(90deg, #10242144, transparent 65%), var(--pants); }
  .left-leg { left: 32%; transform: rotate(4deg); }
  .right-leg { right: 31%; transform: rotate(-4deg); }
  .boot { bottom: 5%; width: 20%; height: 7%; border-radius: 5px 5px 3px 3px; background: #3d2c2a; border-bottom: 2px solid #211d1e; }
  .left-boot { left: 24%; }
  .right-boot { right: 22%; }
  .torso {
    inset: 45% 21% 22%; border: 1px solid var(--coat-shadow); border-radius: 30% 30% 21% 21%;
    background: linear-gradient(116deg,var(--coat-light),var(--coat) 53%,var(--coat-shadow));
    box-shadow: inset 0 1px #f7d8ac60, 0 3px 4px #1e271e3e;
  }
  .neck { left: 37%; top: -11%; width: 26%; height: 24%; border-radius: 21%; background: linear-gradient(var(--skin-shadow),var(--skin)); }
  .shirt { inset: 8% 30% 50%; background: var(--shirt); clip-path: polygon(0 0,50% 24%,100% 0,50% 100%); }
  .seam { left: 48%; top: 43%; width: 1px; bottom: 6%; background: var(--coat-shadow); box-shadow: 1px 0 #f7d8ac60; }
  .pocket { left: 13%; top: 45%; width: 22%; height: 24%; border: 1px solid var(--coat-shadow); border-radius: 2px 2px 4px 4px; background: var(--coat-light); }
  .detail { right: 17%; top: 32%; width: 18%; height: 14%; border-radius: 1px; background: #eee0b1; border-bottom: 2px solid #ac9359; }
  .figure[data-character='toni'] .shirt { inset: 5% 25% 35%; background: linear-gradient(90deg, var(--shirt) 38%, #b67553 39% 61%, var(--shirt) 62%); }
  .figure[data-character='toni'] .detail { left: 24%; top: 35%; width: 2px; height: 20%; background: #bd8751; transform: rotate(12deg); }
  .figure[data-character='ruth'] .shirt { inset: 7% 22% 52%; clip-path: polygon(0 8%,100% 0,87% 57%,64% 57%,63% 100%,41% 100%,41% 62%,10% 70%); }
  .figure[data-character='ruth'] .detail { right: 23%; top: 25%; width: 12%; aspect-ratio: 1; height: auto; border-radius: 50%; background: #ebbd67; }

  .arm { top: 47%; width: 16%; height: 27%; border: 1px solid var(--coat-shadow); border-radius: 8px; background: linear-gradient(90deg,var(--coat-light),var(--coat) 85%); transform-origin: 50% 18%; }
  .arm::after { content: ''; position: absolute; inset: auto 0 -12%; height: 29%; border-radius: 38%; background: var(--skin); border: 1px solid var(--skin-shadow); }
  .left-arm { left: 15%; transform: rotate(12deg); }
  .right-arm { right: 13%; transform: rotate(-12deg); }
  .figure[data-action='greet'] .right-arm { animation: wave .85s ease-in-out both; }
  .figure[data-action='point'] .right-arm { animation: point .9s ease-in-out both; }
  .figure:is([data-action='open-letter'],[data-action='handoff']) .right-arm { animation: reach .7s ease both; }
  .prop { bottom: 20%; left: 15%; width: 31%; height: 19%; border: 1px solid #4d392f; box-shadow: 1px 3px 4px #13252270; transform: rotate(-12deg); }
  .prop::before, .prop::after { content: ''; position: absolute; }
  .prop[data-prop='mail-satchel'] { border-radius: 4px 4px 6px 6px; background: linear-gradient(#a27352 40%,#744d3a 42%); }
  .prop[data-prop='mail-satchel']::before { inset: -24% 20% auto; height: 39%; border: 2px solid #805236; border-bottom: 0; border-radius: 5px 5px 0 0; }
  .prop[data-prop='mail-satchel']::after { left: 43%; top: 30%; width: 16%; height: 27%; background: #e3b56a; border-radius: 1px; }
  .prop[data-prop='ledger'] { bottom: 27%; left: 14%; height: 21%; transform: rotate(13deg); border-radius: 2px; background: linear-gradient(90deg,#534039 0 14%,#80624c 15% 23%,#ddd1a9 24%); }
  .prop[data-prop='ledger']::before { inset: 21% 13% 17% 33%; background: repeating-linear-gradient(#a5966c 0 1px, transparent 1px 3px); }
  .prop[data-prop='file-folder'] { left: 14%; bottom: 25%; width: 36%; height: 17%; transform: rotate(-8deg); border-radius: 2px; background: linear-gradient(#cf9f63 0 23%,#bc8b52 25%); }
  .prop[data-prop='file-folder']::before { inset: -18% auto auto 11%; width: 42%; height: 28%; border-radius: 2px; background: #e1b779; }
  .prop[data-prop='file-folder']::after { inset: 49% auto auto 19%; width: 48%; height: 22%; background: #e9d8ae; }

  .head { left: 20%; top: 6%; width: 61%; height: 43%; transform-origin: 50% 80%; }
  .face { inset: 9% 7% 0; border: 1px solid var(--skin-shadow); border-radius: 45% 45% 43% 43%; background: radial-gradient(ellipse at 18% 68%,#db82624d,transparent 25%), radial-gradient(ellipse at 84% 68%,#db82624d,transparent 25%), linear-gradient(120deg,#fff1ce3b,transparent 57%,#81432f35),var(--skin); }
  .ear { top: 52%; width: 17%; height: 24%; border-radius: 50%; background: var(--skin); border: 1px solid var(--skin-shadow); }
  .left-ear { left: 1%; }
  .right-ear { right: 1%; }
  .hair-back { inset: 3% -1% 26%; border-radius: 48% 47% 25% 23%; background: var(--hair); }
  .hair-front { top: 0; left: 3%; width: 93%; height: 35%; border-radius: 57% 49% 29% 18%; background: linear-gradient(133deg,var(--hair-light),var(--hair) 69%); }
  .hair-front::after { content: ''; position: absolute; width: 54%; height: 61%; right: 4%; top: 61%; background: var(--hair); border-radius: 0 21% 90% 22%; transform: rotate(17deg); }
  .figure[data-character='mara'] .hair-back { inset: 5% -11% 1% 0; border-radius: 49% 46% 41% 28%; }
  .figure[data-character='mara'] .hair-back::after { content: ''; position: absolute; left: 87%; top: 57%; width: 25%; height: 58%; border-radius: 26% 62% 80% 34%; background: var(--hair); transform: rotate(-12deg); }
  .figure[data-character='mara'] .left-ear::after { content: ''; position: absolute; left: 18%; top: 71%; width: 40%; height: 42%; border-radius: 50%; border: 1px solid #efd392; }
  .figure[data-character='toni'] .head { left: 23%; width: 55%; }
  .figure[data-character='toni'] .face { border-radius: 32% 34% 39% 41%; }
  .figure[data-character='toni'] .hair-front { top: 2%; height: 29%; border-radius: 41% 45% 13% 9%; }
  .figure[data-character='toni'] .hair-front::after { width: 32%; height: 55%; left: 10%; transform: rotate(-21deg); }
  .figure[data-character='ruth'] .head { top: 8%; }
  .figure[data-character='ruth'] .hair-back { inset: 9% -8% 6%; border-radius: 55% 52% 29% 30%; }
  .figure[data-character='ruth'] .hair-front { height: 32%; }
  .figure[data-character='ruth'] .hair-front::after { width: 66%; top: 52%; background: var(--hair-light); transform: rotate(13deg); }
  .brows, .eyes { left: 19%; right: 19%; }
  .brows { top: 42%; height: 8%; }
  .brows::before, .brows::after { content: ''; position: absolute; inset: 0 auto auto 0; width: 32%; height: 2px; border-radius: 50%; background: var(--hair); transform: rotate(-8deg); }
  .brows::after { inset: 0 0 auto auto; transform: rotate(8deg); }
  .eyes { top: 51%; height: 12%; display: flex; justify-content: space-between; transform-origin: center; animation: blink 4.7s var(--blink-delay) ease infinite; }
  .eye { position: relative; width: 37%; height: 100%; border: 1px solid #533c33; border-radius: 49%; background: #fff1d8; overflow: hidden; }
  .eye::after { content: ''; position: absolute; inset: 0 22% 0 33%; border-radius: 50%; background: #293630; }
  .glasses { inset: 47% 11% auto; height: 18%; background: linear-gradient(#54413b,#54413b) center / 20% 1px no-repeat; }
  .glasses::before, .glasses::after { content: ''; position: absolute; width: 38%; height: 100%; border: 1px solid #4c413b; border-radius: 2px; background: #d8e6d025; }
  .glasses::before { left: 0; }
  .glasses::after { right: 0; }
  .figure[data-character='ruth'] .glasses::before, .figure[data-character='ruth'] .glasses::after { border-radius: 50%; border-color: #725644; }
  .nose { top: 62%; left: 47%; width: 13%; height: 10%; border: solid var(--skin-shadow); border-width: 0 0 1px 1px; border-radius: 45%; }
  .mouth { top: 80%; left: 37%; width: 26%; height: 9%; border-bottom: 1px solid #884d46; border-radius: 50%; }


  .speaking .head { animation: nod .62s ease-in-out both; }
  .figure[data-character='toni'].speaking .prop { animation: check-ledger .76s ease-in-out both; }
  .figure[data-character='ruth'].speaking .head { animation-duration: .9s; }
  .smiling .mouth { height: 13%; border-bottom-width: 2px; }
  .walking { animation: stride-bob var(--stride-duration) linear infinite; }
  .walking :is(.leg, .boot) { animation: stride var(--stride-duration) ease-in-out infinite alternate; }
  .walking :is(.right-leg, .right-boot) { animation-direction: alternate-reverse; }
  .walking .right-arm { animation: swing var(--stride-duration) ease-in-out infinite alternate; }
  .figure .mouth[data-mouth='A'] { height: 0; border-radius: 0; }
  .figure .mouth:not([data-mouth='X'], [data-mouth='A']) { background: #723936; border: 0; }
  .mouth[data-mouth='B'] { height: 6%; }
  .mouth[data-mouth='C'] { height: 14%; }
  .mouth[data-mouth='D'] { height: 20%; width: 30%; left: 35%; }
  .mouth[data-mouth='E'] { height: 16%; width: 18%; left: 41%; }
  .mouth[data-mouth='F'] { height: 10%; width: 12%; left: 44%; }
  .mouth[data-mouth='G'] { height: 8%; box-shadow: inset 0 1px #fff3da; }
  .mouth[data-mouth='H'] { height: 15%; box-shadow: inset 0 -2px #de8379; }
  .paused, .paused :is(.eyes, .arm, .head, .mouth, .prop, .leg, .boot) { animation-play-state: paused !important; }
  .reduced, .reduced :is(.eyes, .arm, .head, .mouth, .prop, .leg, .boot) { animation: none !important; }
  @media (prefers-reduced-motion: reduce) {
    .figure, .figure :is(.eyes, .arm, .head, .mouth, .prop, .leg, .boot) { animation: none !important; }
  }
  @keyframes arrive { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: translateX(0); } }
  @keyframes blink { 0%, 62%, 67%, 100% { transform: scaleY(1); } 64%, 65% { transform: scaleY(.14); } }

  @keyframes nod { 40% { transform: translateY(2px) rotate(4deg); } }
  @keyframes wave { 25%, 65% { transform: rotate(-125deg); } 45%, 80% { transform: rotate(-98deg); } }
  @keyframes point { 30%, 75% { transform: rotate(-73deg); } }
  @keyframes reach { 45% { transform: rotate(-62deg); } }
  @keyframes check-ledger { 40% { transform: translateY(-5px) rotate(5deg); } }
  @keyframes stride-bob { 0%, 100% { transform: translateY(0) rotate(2deg); } 50% { transform: translateY(-3%) rotate(2deg); } }
  @keyframes stride { from { translate: -19% 0; rotate: -9deg; } to { translate: 23% -10%; rotate: 10deg; } }
  @keyframes swing { from { rotate: -15deg; } to { rotate: 13deg; } }
</style>
