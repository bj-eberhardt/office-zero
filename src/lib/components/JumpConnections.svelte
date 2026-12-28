<script lang="ts">
  import { afterUpdate, onMount } from 'svelte';
  import type { Instruction } from '#lib/core/types';
  import { isJump, jumpRow, programEnd, type ProgramLine } from '#lib/core/jumpTargets';
  import { jumpColor } from './jumpColors';

  export let lines: ProgramLine[];
  export let instructions: Instruction[];
  export let hidden = false;
  export let onTarget: (source: string, target: string) => void;

  type Edge = { line: number; id: string; top: number; bottom: number; left: number; right: number };
  type Drag = {
    id: string; pointer: number; x: number; y: number; target: string | null; handle: Element;
    originX: number; originY: number; moved: boolean;
  };
  let svg: SVGSVGElement;
  let edges: Edge[] = [];
  let width = 0;
  let height = 0;
  let drag: Drag | null = null;
  let scrollFrame = 0;
  let scrollHost: Element;
  let palette: Element | null;
  let previousTime = 0;

  $: edgeById = new Map(edges.map((edge) => [edge.id, edge]));
  $: snap = drag?.moved && drag.target ? edgeById.get(drag.target) : undefined;
  $: connections = layoutConnections(instructions, lines, edgeById, drag, width, height);
  $: snapColor = connections.find(({ moving }) => moving)?.color;

  function layoutConnections(instructions: Instruction[], lines: ProgramLine[], edgeById: Map<string, Edge>, drag: Drag | null, width: number, height: number) {
    const targetCounts = new Map<string, number>();
    const jumps = instructions.filter(({ op }) => isJump(op)).flatMap((instruction) => {
      const source = edgeById.get(instruction.id);
      if (!source) return [];
      const moving = drag?.moved && drag.id === instruction.id ? drag : null;
      const slot = jumpRow(instructions, lines, instruction);
      const targetId = moving ? moving.target : slot === lines.length ? programEnd : lines[slot]?.id;
      const target = targetId ? edgeById.get(targetId) : undefined;
      if (!target && !moving) return [];
      if (target) targetCounts.set(target.id, (targetCounts.get(target.id) ?? 0) + 1);
      return [{ instruction, source, target, moving }];
    });

    const targetRanks = new Map<string, number>();
    return jumps.map(({ instruction, source, target, moving }, index) => {
      const startX = source.right + 13;
      const startY = (source.top + source.bottom) / 2;
      const approachLength = 22;
      let endX = target?.right ?? Math.min(width - approachLength - 12, Math.max(12, moving?.x ?? startX));
      let endY = target?.top ?? Math.min(height - 4, Math.max(4, moving?.y ?? startY));

      if (target) {
        const count = targetCounts.get(target.id) ?? 1;
        const rank = targetRanks.get(target.id) ?? 0;
        targetRanks.set(target.id, rank + 1);
        if (count > 1) {
          // Keep the fan close to its edge, including when several arrows share the first row.
          const spread = Math.min(22, (count - 1) * 12);
          endY = Math.max(0, target.top - spread / 2) + (spread * rank) / (count - 1);
          if (count > 3) endX += (rank % 2) * 13;
        }
      }

      const approachX = endX + approachLength;
      const rail = Math.min(width - 5, Math.max(startX, approachX) + 26 + index % 3 * 6);
      return {
        id: instruction.id,
        label: instruction.jumpLabel,
        color: jumpColor(instruction.jumpLabel),
        path: `M ${startX} ${startY} C ${rail} ${startY}, ${rail} ${endY}, ${approachX} ${endY} L ${endX} ${endY}`,
        arrowheadTransform: `translate(${endX} ${endY})`,
        targetLine: target?.line,
        moving: Boolean(moving),
      };
    });
  }

  function measure() {
    const list = svg?.parentElement;
    if (!list) return;
    width = list.clientWidth;
    height = list.clientHeight;
    const next = Array.from(list.querySelectorAll<HTMLElement>('[data-row-position]'), (row, index) => ({
      line: index + 1,
      id: row.dataset.instructionId ?? row.dataset.commentId!,
      top: row.offsetTop,
      bottom: row.offsetTop + row.offsetHeight,
      left: row.offsetLeft,
      right: row.offsetLeft + row.offsetWidth,
    }));
    const last = next.at(-1);
    if (last) next.push({ ...last, id: programEnd, line: next.length + 1, top: last.bottom });
    if (JSON.stringify(next) !== JSON.stringify(edges)) edges = next;
  }

  onMount(() => {
    const observer = new ResizeObserver(measure);
    if (svg.parentElement) observer.observe(svg.parentElement);
    measure();
    return () => {
      cancel();
      observer.disconnect();
    };
  });
  afterUpdate(() => {
    // Scrolling moves the entire SVG while the row offsets stay fixed.
    if (!drag) measure();
  });

  function locate(event: PointerEvent) {
    const bounds = svg.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    // Keep the drop marker below the sticky commands when dragging upwards.
    const y = Math.max(event.clientY, palette?.getBoundingClientRect().bottom ?? 0) - bounds.top;
    if (!edges.length || x < 0 || x > width || y < 0 || y > edges[edges.length - 1].bottom + 16) return { x, y, target: null };
    const closest = edges.reduce((best, edge) => Math.abs(edge.top - y) < Math.abs(best.top - y) ? edge : best);
    return { x, y, target: closest.id };
  }

  export function start(event: PointerEvent, id: string) {
    if (event.button !== 0 || drag || !(event.currentTarget instanceof Element)) return;
    event.preventDefault();
    const handle = event.currentTarget;
    if (handle instanceof HTMLElement) handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    const panel = svg.closest('.workflow-float');
    scrollHost = panel && getComputedStyle(panel).overflowY === 'auto' ? panel : document.scrollingElement!;
    palette = panel?.querySelector('.command-palette') ?? null;
    measure();
    drag = {
      id, pointer: event.pointerId, handle, ...locate(event),
      originX: event.clientX, originY: event.clientY, moved: false,
    };
  }

  function scrollAtEdge(event: PointerEvent, time: number) {
    scrollFrame = 0;
    if (!drag?.moved || !edges.length) return;
    const { clientX, clientY } = event;
    const bounds = svg.getBoundingClientRect();
    if (clientX < bounds.left || clientX > bounds.right) return;

    const panel = scrollHost === document.scrollingElement ? null : scrollHost.getBoundingClientRect();
    const top = Math.max(0, panel?.top ?? 0, palette?.getBoundingClientRect().bottom ?? 0);
    const bottom = Math.min(window.innerHeight, panel?.bottom ?? window.innerHeight);
    const margin = Math.min(60, (bottom - top) / 4);
    if (margin <= 0) return;
    const scrollDown = clientY > bottom - margin && bounds.top + edges[edges.length - 1].top > bottom;
    const scrollUp = clientY < top + margin && bounds.top + edges[0].top < top;
    const direction = scrollDown ? 1 : scrollUp ? -1 : 0;
    if (!direction) return;

    // Keep the first or last target under the pointer when the list ends.
    const edge = direction > 0 ? edges[edges.length - 1] : edges[0];
    const distance = (bounds.top + edge.top - Math.max(top, clientY)) * direction;
    if (distance < 1) return;
    const inset = direction > 0 ? bottom - clientY : clientY - top;
    const speed = 900 * (1 - Math.max(0, inset) / margin);
    const elapsed = Math.min(50, time - previousTime);
    previousTime = time;
    const before = scrollHost.scrollTop;
    scrollHost.scrollTop += direction * Math.min(distance, Math.max(1, speed * elapsed / 1000));
    if (scrollHost.scrollTop === before) return;
    drag = { ...drag, ...locate(event) };
    scrollFrame = requestAnimationFrame(next => scrollAtEdge(event, next));
  }

  function move(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.originX, event.clientY - drag.originY) < 4) return;
    drag = { ...drag, ...locate(event), moved: true };
    if (scrollFrame) cancelAnimationFrame(scrollFrame);
    else previousTime = performance.now();
    scrollFrame = requestAnimationFrame(time => scrollAtEdge(event, time));
  }

  function cancel() {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    if (drag?.handle.hasPointerCapture(drag.pointer)) drag.handle.releasePointerCapture(drag.pointer);
    drag = null;
  }

  function finish(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const { id, moved } = drag;
    const target = moved ? locate(event).target : null;
    cancel();
    if (target) onTarget(id, target);
  }

  function pointerCancel(event: PointerEvent) {
    if (drag?.pointer === event.pointerId) cancel();
  }
</script>

<svelte:window
  on:pointermove={move}
  on:pointerup={finish}
  on:pointercancel={pointerCancel}
  on:blur={cancel}
  on:keydown={(event) => { if (event.key === 'Escape') cancel(); }}
/>

<svg class="jump-connections" bind:this={svg} aria-hidden="true">
  {#if !hidden}
    {#if snap}
      <rect
        data-testid="jump-snap-edge"
        data-target-line={snap.line}
        x={snap.left + 4}
        y={snap.top - 2}
        width={snap.right - snap.left - 12}
        height="4"
        rx="2"
        class="snap-edge"
        fill={snapColor}
      />
    {/if}
    {#each connections as connection (connection.id)}
      <path
        data-testid="jump-arrow"
        data-jump-label={connection.label}
        data-target-line={connection.targetLine}
        class:moving={connection.moving}
        class="connection"
        stroke={connection.color}
        d={connection.path}
      />
    {/each}
    <!-- Place touch targets behind the visible tips so shared targets remain individually draggable. -->
    {#each connections as connection (connection.id)}
      <!-- svelte-ignore a11y_no_static_element_interactions (The jump button provides the keyboard and screen-reader control.) -->
      <rect
        class="arrowhead-touch-target"
        x="-6"
        y="-20"
        width="44"
        height="40"
        fill="transparent"
        transform={connection.arrowheadTransform}
        on:pointerdown={(event) => start(event, connection.id)}
      />
    {/each}
    {#each connections as connection (connection.id)}
      <!-- svelte-ignore a11y_no_static_element_interactions (The jump button provides the keyboard and screen-reader control for this same action.) -->
      <polygon
        data-testid="jump-arrowhead"
        data-jump-label={connection.label}
        data-target-line={connection.targetLine}
        class="arrowhead"
        fill={connection.color}
        points="0,0 13,-7 13,7"
        transform={connection.arrowheadTransform}
        on:pointerdown={(event) => start(event, connection.id)}
      />
    {/each}
  {/if}
</svg>

<style>
  .jump-connections {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
    /* Android can cancel the gesture if touch-action is only set on the SVG polygon. */
    touch-action: none;
    user-select: none;
  }
  .arrowhead-touch-target { display: none; }
  @media (any-pointer: coarse) {
    .arrowhead-touch-target { display: inline; pointer-events: visiblePainted; cursor: grab; }
  }
  .connection { fill: none; stroke-width: 2; stroke-linecap: round; }
  .moving { stroke-width: 3; }
  .arrowhead {
    stroke: #121d1e;
    stroke-width: 3;
    stroke-linejoin: round;
    paint-order: stroke fill;
    pointer-events: visiblePainted;
    cursor: grab;
  }
  .arrowhead:active { cursor: grabbing; }
</style>
