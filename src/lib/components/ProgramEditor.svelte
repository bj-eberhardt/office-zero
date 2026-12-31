<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import Grip from '@lucide/svelte/icons/grip';
  import PanelTopClose from '@lucide/svelte/icons/panel-top-close';
  import PanelTopOpen from '@lucide/svelte/icons/panel-top-open';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { flip } from 'svelte/animate';
  import { onDestroy, tick } from 'svelte';
  import { commentLimit, serializeProgramText } from '#lib/core/programText';
  import { createId } from '#lib/createId';
  import { formatMemoryOperand, needsMemoryOperand } from '#lib/core/types';
  import type { Instruction, Language, MemoryOperand, OpCode, Program, ProgramComment, ProgramSnapshot } from '#lib/core/types';
  import { isJump, jumpRow, programEnd, programLines, targetAt, withJumpLabels, type ProgramLine } from '#lib/core/jumpTargets';
  import { descriptionFor, labelFor, t } from '#lib/content/i18n';
  import type { WalkthroughInstruction } from '#lib/content/walkthroughExercise';
  import CommandGuide from './CommandGuide.svelte';
  import TextEditDialog from './TextEditDialog.svelte';
  import JumpConnections from './JumpConnections.svelte';
  import { jumpColor } from './jumpColors';
  import MemorySlotPicker from './MemorySlotPicker.svelte';

  export let program: Program;
  export let availableOps: OpCode[] = [];
  export let warehouseGrid: import('#lib/core/types').LevelDefinition['warehouseGrid'] = undefined;
  export let memorySlots: number[] = [];
  export let allowIndirect = false;
  export let activeInstructionId: string | null = null;
  export let breakpoints: ReadonlySet<string> = new Set();
  export let haltedInstructionId: string | null = null;
  export let onToggleBreakpoint: (id: string) => void = () => {};
  export let onChange: (program: Program) => void;
  export let onDialogDismiss: (() => void) | undefined = undefined;
  export let onWorkflowPointerDown: (event: PointerEvent) => void = () => {};
  export let onWorkflowPointerMove: (event: PointerEvent) => void = () => {};
  export let onWorkflowPointerUp: (event: PointerEvent) => void = () => {};
  export let onWorkflowKeyDown: (event: KeyboardEvent) => void = () => {};
  export let language: Language = 'de';
  export let reducedMotion = false;
  export let walkthroughActive = false;
  export let practiceInstruction: WalkthroughInstruction | undefined = undefined;

  type Dragged = { kind: 'new-command'; op: OpCode } | { kind: 'new-comment' } | { kind: 'move-instruction' | 'move-comment'; id: string };
  type EditorRow =
    | { key: string; kind: 'instruction'; instruction: Instruction; index: number; instructionIndex: number; line: number | null; preview: boolean }
    | { key: string; kind: 'comment'; comment: ProgramComment; index: number; line: null; preview: boolean };
  let dragged: Dragged | null = null;
  let dropIndex: number | null = null;
  let dropMidpoints: number[] = [];
  let list: HTMLDivElement;
  let palette: HTMLDivElement;

  export function revealBreakpoint() {
    const panel = list?.closest('.workflow-float');
    const row = list?.querySelector('[data-halted="true"]')?.closest('.program-line');
    if (!panel || !row || workflowMinimized || panel.scrollHeight <= panel.clientHeight) return;
    const bounds = row.getBoundingClientRect();
    const top = palette.getBoundingClientRect().bottom + 8;
    const bottom = panel.getBoundingClientRect().bottom - 8;
    if (bounds.top < top) panel.scrollTop += bounds.top - top;
    else if (bounds.bottom > bottom) panel.scrollTop += bounds.bottom - bottom;
  }

  export function revealCurrentInstruction() {
    const row = list.querySelector('[aria-current="step"]');
    if (!row) return;
    const bounds = row.getBoundingClientRect();
    const top = palette.getBoundingClientRect().bottom + 12;
    if (bounds.top < top || bounds.bottom > window.innerHeight) {
      window.scrollBy(0, bounds.top - top - 48);
    }
  }
  let jumpConnections: JumpConnections;
  let workflowMinimized = false;
  $: if (walkthroughActive) workflowMinimized = false;
  let copyStatus: 'copying' | 'programCopied' | 'programCopyFailed' | null = null;
  let copyFeedbackTimer: ReturnType<typeof setTimeout>;
  let commentEditor: { comment: ProgramComment; slot?: number; trigger: HTMLButtonElement } | null = null;
  let addCommentButton: HTMLButtonElement;
  let editorHeading: HTMLHeadingElement;
  $: undoStack = program.editHistory?.undo ?? [];
  $: redoStack = program.editHistory?.redo ?? [];
  $: programComments = program.comments ?? [];
  $: labelledInstructions = withJumpLabels(program.instructions);
  $: hasJumps = labelledInstructions.some(({ op }) => isJump(op));
  $: copyMessage = copyStatus === 'copying' ? null : copyStatus;

  onDestroy(() => {
    clearDrag();
    copyStatus = null;
    clearTimeout(copyFeedbackTimer);
  });

  function defaultOperand(op: OpCode) {
    if (!needsMemoryOperand(op)) return undefined;
    const operand = practiceInstruction?.op === op ? practiceInstruction.operand : undefined;
    return typeof operand === 'number' ? operand : memorySlots[0];
  }

  function snapshot(): ProgramSnapshot {
    return {
      instructions: program.instructions,
      memoryNames: program.memoryNames,
      comments: programComments,
    };
  }

  function applyEdit(
    instructions: Instruction[],
    comments: ProgramComment[],
    undo: ProgramSnapshot[],
    redo: ProgramSnapshot[],
    memoryNames = program.memoryNames,
  ) {
    onChange({ ...program, instructions, comments, memoryNames, editHistory: { undo, redo }, updatedAt: Date.now() });
  }

  function commit(instructions: Instruction[], comments = programComments) {
    applyEdit(withJumpLabels(instructions), comments, [...undoStack, snapshot()], []);
  }

  $: lines = programLines(labelledInstructions, programComments);
  $: baseRows = editorRows(lines, null, null);
  $: rows = editorRows(lines, dragged, dropIndex);

  function editorRows(lines: ProgramLine[], item: Dragged | null, slot: number | null): EditorRow[] {
    let instructionIndex = 0;
    const result = lines.map((line, index): EditorRow => {
      if (!('op' in line)) return { key: line.id, kind: 'comment', comment: line, index, line: null, preview: false };
      return { key: line.id, kind: 'instruction', instruction: line, index, instructionIndex, line: ++instructionIndex, preview: false };
    });
    if (!item || slot === null) return result;
    const source = 'id' in item ? result.findIndex(({ key }) => key === item.id) : -1;
    if ('id' in item && (source === -1 || source === slot || source + 1 === slot)) return result;
    let preview: EditorRow;
    if (item.kind === 'new-command') {
      preview = {
        key: 'drop-preview', kind: 'instruction',
        instruction: { id: '', op: item.op, operand: defaultOperand(item.op) },
        index: slot, instructionIndex: -1, line: null, preview: true,
      };
    } else if (item.kind === 'new-comment') {
      preview = { key: 'drop-preview', kind: 'comment', comment: { id: '', text: '' }, index: slot, line: null, preview: true };
    } else {
      preview = { ...result[source], key: 'drop-preview', index: slot, preview: true } as EditorRow;
    }
    result.splice(slot, 0, preview);
    let line = 0;
    for (const row of result) {
      if (row.kind === 'instruction') row.line = 'id' in item && item.kind === 'move-instruction' && row.key === item.id ? null : ++line;
    }
    return result;
  }

  function editLines(source: number | null, slot: number, inserted?: ProgramLine) {
    const next = [...lines];
    const removed = source === null ? undefined : next.splice(source, 1)[0];
    const destination = source !== null && source < slot ? slot - 1 : slot;
    if (inserted) next.splice(destination, 0, inserted);
    const commentOnly = !(removed && 'op' in removed) && !(inserted && 'op' in inserted);
    const instructions = commentOnly ? program.instructions : next.filter((line): line is Instruction => 'op' in line);
    const updated = instructions.map((instruction) => {
      if (!isJump(instruction.op)) return instruction;
      if (instruction === inserted && source === null) {
        if (instruction.op === 'jumpZero' || instruction.op === 'jumpNegative') {
          return { ...instruction, ...targetAt(next, destination + 1) };
        }
        return { ...instruction, operand: instructions[0].id };
      }
      // Targets stay in the gap when a row leaves, and precede a row dropped into that gap.
      let position = jumpRow(labelledInstructions, lines, instruction);
      if (position < 0) return instruction;
      if (source !== null && source < position) position--;
      if (inserted && destination < position) position++;
      const target = targetAt(next, position);
      if (commentOnly && instruction.beforeCommentId === target.beforeCommentId) return instruction;
      return { ...instruction, ...target };
    });
    const comments = commentsFromLines(next);
    if (commentOnly && updated.every((entry, index) => entry === instructions[index])) {
      commitComments(comments);
    } else {
      commit(updated, comments);
    }
  }

  // Consecutive comments share the next instruction as their anchor, in display order.
  function commentsFromLines(lines: (Instruction | ProgramComment)[]) {
    const comments: ProgramComment[] = [];
    let beforeInstructionId: string | undefined;
    for (let index = lines.length - 1; index >= 0; index--) {
      const line = lines[index];
      if ('op' in line) beforeInstructionId = line.id;
      else comments.push({ ...line, beforeInstructionId });
    }
    return comments.reverse();
  }

  function add(op: OpCode, slot = baseRows.length) {
    if (!availableOps.includes(op)) return;
    editLines(null, slot, { id: createId(), op, operand: defaultOperand(op) });
  }

  function remove(index: number) {
    editLines(index, index);
  }

  function clearProgram() {
    if (!program.instructions.length && !programComments.length) return;
    clearDrag();
    commit([], []);
  }

  async function copyProgram() {
    if (copyStatus === 'copying') return;
    clearTimeout(copyFeedbackTimer);
    copyStatus = 'copying';
    try {
      await navigator.clipboard.writeText(serializeProgramText(program.instructions, programComments, program.memoryNames));
    } catch {
      if (copyStatus === 'copying') copyStatus = 'programCopyFailed';
      return;
    }
    if (copyStatus !== 'copying') return;
    copyStatus = 'programCopied';
    copyFeedbackTimer = setTimeout(() => { copyStatus = null; }, 2500);
  }

  function updateOperand(id: string, operand: MemoryOperand) {
    const instruction = program.instructions.find((item) => item.id === id);
    if (!instruction || operand === instruction.operand) return;
    if (typeof operand === 'object' && typeof instruction.operand === 'object' && operand.slot === instruction.operand.slot) return;
    commit(labelledInstructions.map((item) => item.id === id ? { ...item, operand } : item));
  }

  function openComment(comment: ProgramComment, trigger: HTMLButtonElement, slot?: number) {
    commentEditor = { comment, trigger, slot };
  }

  async function dismissComment() {
    if (!commentEditor) return;
    const { comment, trigger } = commentEditor;
    commentEditor = null;
    await tick();
    if (!editorHeading?.isConnected || commentEditor) return;

    const savedComment = list.querySelector<HTMLButtonElement>(`[data-comment-id="${CSS.escape(comment.id)}"] .comment-display`);
    const target = [savedComment, trigger, addCommentButton].find((button) =>
      button?.isConnected && !button.disabled && !button.closest('[inert]') && button.getClientRects().length > 0);
    (target ?? editorHeading).focus();
    onDialogDismiss?.();
  }

  function commitComments(comments: ProgramComment[]) {
    applyEdit(program.instructions, comments, [...undoStack, snapshot()], []);
  }

  function saveComment(commentDraft: string) {
    if (!commentEditor || !commentDraft.trim()) return;
    const { comment, slot } = commentEditor;
    if (slot !== undefined) {
      editLines(null, slot, { ...comment, text: commentDraft });
    } else if (comment.text !== commentDraft) {
      commitComments(programComments.map((entry) => entry.id === comment.id ? { ...entry, text: commentDraft } : entry));
    }
    void dismissComment();
  }

  function removeComment() {
    if (!commentEditor || commentEditor.slot !== undefined) return;
    deleteComment(commentEditor.comment.id);
    void dismissComment();
  }

  function deleteComment(id: string) {
    const index = lines.findIndex((line) => line.id === id);
    if (index >= 0) remove(index);
  }

  function addComment(slot = baseRows.length) {
    openComment({ id: createId(), text: '' }, addCommentButton, slot);
  }

  function undo() {
    const previous = undoStack.at(-1);
    if (!previous) return;
    applyEdit(previous.instructions, previous.comments, undoStack.slice(0, -1), [...redoStack, snapshot()], previous.memoryNames ?? {});
  }

  function redo() {
    const next = redoStack.at(-1);
    if (!next) return;
    applyEdit(next.instructions, next.comments, [...undoStack, snapshot()], redoStack.slice(0, -1), next.memoryNames ?? {});
  }

  function moveLine(source: number, slot: number) {
    if (source < 0 || slot < 0 || slot > baseRows.length || slot === source || slot === source + 1) return;
    editLines(source, slot, lines[source]);
  }

  function retargetJump(source: string, target: string) {
    const instruction = labelledInstructions.find(({ id }) => id === source);
    const slot = target === programEnd ? lines.length : lines.findIndex(({ id }) => id === target);
    if (!instruction || !isJump(instruction.op) || slot < 0 || jumpRow(labelledInstructions, lines, instruction) === slot) return;
    const destination = targetAt(lines, slot);
    commit(labelledInstructions.map((entry) => entry.id === source ? { ...entry, ...destination } : entry));
  }

  function moveJumpWithKeyboard(event: KeyboardEvent, source: string, index: number) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const next = index < 0 ? 0 : index + (event.key === 'ArrowUp' ? -1 : 1);
    if (next >= 0 && next <= lines.length) retargetJump(source, lines[next]?.id ?? programEnd);
  }

  function jumpTitle(language: Language, index: number, length: number) {
    const target = index === length ? t(language, 'jumpTargetEnd')
      : index < 0 ? t(language, 'jumpTargetMissing')
      : t(language, 'jumpTargetBeforeLine', { line: index + 1 });
    return target + ' · ' + t(language, 'moveJumpTarget');
  }

  function startDrag(event: DragEvent, item: Dragged) {
    if (!event.dataTransfer) return;
    if (touch) {
      event.preventDefault();
      return;
    }
    if (item.kind.startsWith('move-') && event.target instanceof Element && event.target.closest('[data-operand-picker], .remove-line, .jump-handle')) {
      event.preventDefault();
      return;
    }
    beginDrag(item);
    event.dataTransfer.effectAllowed = item.kind.startsWith('new-') ? 'copy' : 'move';
    event.dataTransfer.setData('text/plain', 'id' in item ? item.id : item.kind === 'new-command' ? item.op : 'comment');
    if (item.kind.startsWith('move-') && event.currentTarget instanceof HTMLElement) {
      const row = event.currentTarget.closest('.program-line');
      if (row) event.dataTransfer.setDragImage(row, 14, row.getBoundingClientRect().height / 2);
    }
  }

  function beginDrag(item: Dragged) {
    const listTop = list.getBoundingClientRect().top - list.scrollTop;
    dropMidpoints = Array.from(list.querySelectorAll<HTMLElement>('[data-row-position]'), (row) => {
      const bounds = row.getBoundingClientRect();
      return bounds.top - listTop + bounds.height / 2;
    });
    dragged = item;
    dropIndex = null;
  }

  let touch: {
    pointer: number;
    handle: HTMLElement;
    item: Dragged;
    x: number;
    y: number;
    scrollHost: Element;
  } | null = null;
  let scrollFrame = 0;
  let suppressClick = false;

  $: if (workflowMinimized && touch) clearDrag();

  function touchSource(handle: HTMLElement, item: Dragged) {
    function ignoreDragClick(event: MouseEvent) {
      if (suppressClick && event.detail > 0) {
        event.preventDefault();
        event.stopImmediatePropagation();
        suppressClick = false;
      }
    }

    function preventTouchMenu(event: MouseEvent) {
      if (touch?.handle === handle || ('pointerType' in event && event.pointerType === 'touch')) {
        event.preventDefault();
      }
    }

    function start(event: PointerEvent) {
      suppressClick = false;
      if (event.pointerType !== 'touch' || !event.isPrimary || touch || dragged) return;
      // Keep Android's long press from selecting the label before the first move.
      event.preventDefault();
      const panel = list.closest('.workflow-float');
      const scrollHost = panel && getComputedStyle(panel).overflowY === 'auto' ? panel : document.scrollingElement!;
      handle.setPointerCapture(event.pointerId);
      touch = { pointer: event.pointerId, handle, item, x: event.clientX, y: event.clientY, scrollHost };
    }

    handle.addEventListener('click', ignoreDragClick, true);
    handle.addEventListener('contextmenu', preventTouchMenu);
    handle.addEventListener('pointerdown', start);
    handle.addEventListener('pointermove', moveTouch);
    handle.addEventListener('pointerup', finishTouch);
    handle.addEventListener('pointercancel', cancelTouch);
    handle.addEventListener('lostpointercapture', cancelTouch);
    return {
      update(next: Dragged) { item = next; },
      destroy() {
        if (touch?.handle === handle) clearDrag();
        handle.removeEventListener('click', ignoreDragClick, true);
        handle.removeEventListener('contextmenu', preventTouchMenu);
        handle.removeEventListener('pointerdown', start);
        handle.removeEventListener('pointermove', moveTouch);
        handle.removeEventListener('pointerup', finishTouch);
        handle.removeEventListener('pointercancel', cancelTouch);
        handle.removeEventListener('lostpointercapture', cancelTouch);
      },
    };
  }

  function moveTouch(event: PointerEvent) {
    if (touch?.pointer !== event.pointerId) return;
    if (!dragged) {
      if (Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 8) return;
      beginDrag(touch.item);
      suppressClick = true;
    }
    cancelAnimationFrame(scrollFrame);
    updateTouch(event);
  }

  function updateTouch(event: PointerEvent) {
    if (!touch) return;
    const { clientX, clientY } = event;
    const { scrollHost } = touch;
    const bounds = list.getBoundingClientRect();
    const panel = scrollHost === document.scrollingElement ? null : scrollHost.getBoundingClientRect();
    const top = Math.max(0, panel?.top ?? 0, palette.getBoundingClientRect().bottom);
    const bottom = Math.min(window.innerHeight, panel?.bottom ?? window.innerHeight);
    if (clientX < bounds.left || clientX >= bounds.right || clientY < Math.max(top, bounds.top) || clientY >= Math.min(bottom, bounds.bottom)) {
      dropIndex = null;
      return;
    }
    dropIndex = slotAt(clientY);
    const margin = Math.min(60, (bottom - top) / 4);
    // The palette can sit halfway down the screen while the entire list is visible.
    const nearBottom = clientY > bottom - margin && bounds.bottom > bottom;
    const nearTop = clientY < top + margin && bounds.top < top;
    const direction = nearBottom ? 1 : nearTop ? -1 : 0;
    if (!direction) return;
    const distance = direction > 0 ? bounds.bottom - clientY - 12 : clientY - bounds.top - 12;
    if (distance < 1) return;
    scrollFrame = requestAnimationFrame(() => {
      const before = scrollHost.scrollTop;
      scrollHost.scrollTop += direction * Math.min(10, distance);
      if (scrollHost.scrollTop !== before) updateTouch(event);
    });
  }

  function finishTouch(event: PointerEvent) {
    if (touch?.pointer !== event.pointerId) return;
    if (dragged) updateTouch(event);
    if (dropIndex !== null) applyDrop(dropIndex);
    else clearDrag();
  }

  function cancelTouch(event: PointerEvent) {
    if (touch?.pointer === event.pointerId) clearDrag();
  }

  function clearDrag() {
    if (touch) {
      cancelAnimationFrame(scrollFrame);
      const { handle, pointer } = touch;
      touch = null;
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
    }
    dragged = null;
    dropIndex = null;
    dropMidpoints = [];
  }

  function slotAt(clientY: number) {
    const pointerY = clientY - list.getBoundingClientRect().top + list.scrollTop;
    for (const [index, midpoint] of dropMidpoints.entries()) {
      // Chromium truncates drag coordinates. Treat the center pixel as a drop after the row.
      if (pointerY + 1 <= midpoint) return index;
    }
    return dropMidpoints.length;
  }

  function handleDragOver(event: DragEvent) {
    if (!dragged) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = dragged.kind.startsWith('new-') ? 'copy' : 'move';
    dropIndex = slotAt(event.clientY);
  }

  function handleDragLeave(event: DragEvent) {
    if (event.relatedTarget instanceof Node && list.contains(event.relatedTarget)) return;
    const bounds = list.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX >= bounds.right || event.clientY < bounds.top || event.clientY >= bounds.bottom) {
      dropIndex = null;
    }
  }

  function handleDrop(event: DragEvent) {
    if (!dragged) return;
    event.preventDefault();
    applyDrop(slotAt(event.clientY));
  }

  function applyDrop(slot: number) {
    if (!dragged) return;
    if (dragged.kind === 'new-command') {
      add(dragged.op, slot);
    } else if (dragged.kind === 'new-comment') {
      addComment(slot);
    } else {
      const { id } = dragged;
      moveLine(baseRows.findIndex(({ key }) => key === id), slot);
    }
    clearDrag();
  }

  function moveWithKeyboard(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    moveLine(index, event.key === 'ArrowUp' ? index - 1 : index + 2);
  }

</script>

<section class="editor-panel" class:minimized={workflowMinimized} class:reduced={reducedMotion} data-testid="program-editor" aria-labelledby="editor-title">
  <div class="panel-heading">
    <button
      class="workflow-drag-handle"
      type="button"
      data-workflow-drag
      data-testid="workflow-drag-handle"
      aria-label={t(language, 'moveWorkflow')}
      title={t(language, 'moveWorkflow')}
      on:pointerdown={onWorkflowPointerDown}
      on:pointermove={onWorkflowPointerMove}
      on:pointerup={onWorkflowPointerUp}
      on:pointercancel={onWorkflowPointerUp}
      on:keydown={onWorkflowKeyDown}
    >
      <Grip size={16} aria-hidden="true" />
    </button>
    <div class="workflow-title">
      {#if !workflowMinimized}
        <span class="eyebrow">{t(language, 'program')}</span>
      {/if}
      <h2 id="editor-title" data-testid="workflow-title" class:eyebrow={workflowMinimized} bind:this={editorHeading} tabindex="-1">
        {t(language, workflowMinimized ? 'program' : 'workflow')}
      </h2>
    </div>
    <div class="editor-actions">
      <button class="icon-button" data-testid="program-undo" on:click={undo} disabled={!undoStack.length} aria-label={t(language, 'undo')}>↶</button>
      <button class="icon-button" data-testid="program-redo" on:click={redo} disabled={!redoStack.length} aria-label={t(language, 'redo')}>↷</button>
    </div>
    <button
      class="workflow-toggle"
      type="button"
      data-testid="workflow-toggle"
      aria-label={t(language, workflowMinimized ? 'maximizeWorkflow' : 'minimizeWorkflow')}
      aria-controls="workflow-editor-content"
      aria-expanded={!workflowMinimized}
      title={t(language, workflowMinimized ? 'maximizeWorkflow' : 'minimizeWorkflow')}
      on:click={() => { workflowMinimized = !workflowMinimized; }}
    >
      {#if workflowMinimized}
        <PanelTopOpen size={18} aria-hidden="true" />
      {:else}
        <PanelTopClose size={18} aria-hidden="true" />
      {/if}
    </button>
  </div>

  <div
    id="workflow-editor-content"
    class="workflow-content"
    class:collapsed={workflowMinimized}
    aria-hidden={workflowMinimized}
    inert={workflowMinimized}
  >
    <div class="workflow-content-inner">
      <div class="command-palette" bind:this={palette} data-testid="command-palette" role="group" aria-label={t(language, 'commands')}>
      <div class="command-buttons">
        {#each availableOps as op}
          <button class="command-chip" data-testid={`command-${op}`} data-walkthrough-anchor={op} use:touchSource={{ kind: 'new-command', op }} draggable={touch === null} on:dragstart={(event) => startDrag(event, { kind: 'new-command', op })} on:dragend={clearDrag} on:click={() => add(op)} title={descriptionFor(language, op)}>
            {labelFor(op)}
          </button>
        {/each}
        <button
          class="command-chip comment-command"
          data-testid="command-comment"
          type="button"
          draggable={touch === null}
          use:touchSource={{ kind: 'new-comment' }}
          bind:this={addCommentButton}
          aria-haspopup="dialog"
          on:dragstart={(event) => startDrag(event, { kind: 'new-comment' })}
          on:dragend={clearDrag}
          on:click={() => addComment()}
        >{t(language, 'addComment')}</button>
      </div>
      <CommandGuide {availableOps} {language} {allowIndirect} onDismiss={onDialogDismiss} />
    </div>

    <div class="program-list" class:has-jumps={hasJumps} class:dragging={dragged !== null} bind:this={list} data-testid="program-list" data-walkthrough-anchor="workflow" role="list" aria-label={t(language, 'workflow')} on:drop={handleDrop} on:dragover={handleDragOver} on:dragleave={handleDragLeave}>
      {#if rows.length === 0}
        <div role="listitem" class="empty-program">
          {t(language, 'emptyProgram')}
        </div>
      {/if}
      {#each rows as row (row.key)}
        <div
          role="listitem"
          class="program-line"
          class:comment-line={row.kind === 'comment'}
          class:active-line={row.kind === 'instruction' && !row.preview && activeInstructionId === row.key}
          class:halted-line={row.kind === 'instruction' && !row.preview && haltedInstructionId === row.key}
          class:drag-source={dragged && 'id' in dragged && dragged.id === row.key}
          class:drop-preview={row.preview}
          data-testid={row.preview ? 'drop-preview' : row.kind === 'comment' ? 'comment-row' : 'program-row'}
          data-op={row.kind === 'instruction' ? row.instruction.op : undefined}
          data-line={row.line ?? undefined}
          data-row-position={row.preview ? undefined : row.index}
          data-row-index={row.kind === 'instruction' && !row.preview ? row.instructionIndex : undefined}
          data-instruction-id={row.kind === 'instruction' && !row.preview ? row.key : undefined}
          data-comment-id={row.kind === 'comment' && !row.preview ? row.key : undefined}
          aria-hidden={row.preview ? 'true' : undefined}
          aria-current={row.kind === 'instruction' && !row.preview && activeInstructionId === row.key ? 'step' : undefined}
          draggable={!row.preview && touch === null}
          on:dragstart={(event) => {
            if (!row.preview) startDrag(event, { kind: row.kind === 'comment' ? 'move-comment' : 'move-instruction', id: row.key });
          }}
          on:dragend={clearDrag}
          animate:flip={{ duration: reducedMotion || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0 : 140 }}
        >
          {#if row.kind === 'comment'}
            {#if row.preview}
              <span class="drag-handle">⠿</span>
              <span class="comment-preview">{t(language, 'commentRow')}</span>
            {:else}
              <button
                type="button"
                class="drag-handle"
                use:touchSource={{ kind: 'move-comment', id: row.key }}
                data-testid="comment-handle"
                aria-label={t(language, 'moveComment')}
                title={t(language, 'moveComment')}
              >⠿</button>
              <span class="line-number" aria-hidden="true"></span>
              <button
                type="button"
                class="comment-display"
                data-testid="comment-display"
                aria-haspopup="dialog"
                on:click={(event) => openComment(row.comment, event.currentTarget)}
              >{row.comment.text || t(language, 'emptyComment')}</button>
              <button
                type="button"
                class="remove-line"
                data-testid="remove-comment-row"
                aria-label={t(language, 'removeComment')}
                on:click={() => deleteComment(row.key)}
              >×</button>
            {/if}
          {:else}
            {#if row.preview}
              <span class="drag-handle">⠿</span>
            {:else}
              <button
                class="drag-handle"
                use:touchSource={{ kind: 'move-instruction', id: row.key }}
                data-testid="instruction-handle"
                draggable={touch === null}
                aria-label={`${row.line} · ${labelFor(row.instruction.op)} · ${t(language, 'moveInstruction')}`}
                title={t(language, 'moveInstruction')}
                on:keydown={(event) => moveWithKeyboard(event, row.index)}
              >⠿</button>
            {/if}
            {#if row.preview || row.line === null}
              <span class="line-number" aria-hidden="true">—</span>
            {:else}
              {@const marked = breakpoints.has(row.key)}
              {@const halted = haltedInstructionId === row.key}
              {@const hint = t(language, marked ? 'removeBreakpoint' : 'setBreakpoint', { line: row.line })}
              <button type="button" class="line-number" data-testid="breakpoint" data-halted={halted}
                aria-pressed={marked} aria-label={hint} title={hint}
                on:click={() => onToggleBreakpoint(row.key)}>
                <span class="breakpoint-dot" aria-hidden="true"></span>
                {String(row.line).padStart(2, '0')}
                <span class="playhead" aria-hidden="true">▸</span>
              </button>
            {/if}
            <span class="instruction-name">{labelFor(row.instruction.op)}</span>
            {#if row.preview}
              {#if needsMemoryOperand(row.instruction.op)}
                <span class="preview-operand">{formatMemoryOperand(typeof row.instruction.operand !== 'string' ? row.instruction.operand : undefined)}</span>
              {/if}
            {:else}
              {#if needsMemoryOperand(row.instruction.op)}
                <MemorySlotPicker
                  {warehouseGrid}
                  slots={memorySlots}
                  operand={typeof row.instruction.operand !== 'string' ? row.instruction.operand : undefined}
                  {allowIndirect}
                  {language}
                  label={t(language, 'operandForLine', { line: program.instructions.findIndex(({ id }) => id === row.key) + 1 })}
                  onSelect={(operand) => updateOperand(row.key, operand)}
                />
              {/if}
              <button class="remove-line" data-testid="remove-instruction" on:click={() => remove(row.index)} aria-label={t(language, 'removeLine', { line: program.instructions.findIndex(({ id }) => id === row.key) + 1 })}>×</button>
              {#if isJump(row.instruction.op)}
                {@const targetIndex = jumpRow(labelledInstructions, lines, row.instruction)}
                <button
                  type="button"
                  class="jump-handle"
                  class:unlinked={targetIndex < 0}
                  data-testid="jump-handle"
                  data-jump-label={row.instruction.jumpLabel}
                  style:--jump-color={jumpColor(row.instruction.jumpLabel)}
                  aria-label={`${row.instruction.jumpLabel} · ${jumpTitle(language, targetIndex, lines.length)}`}
                  title={`${row.instruction.jumpLabel} · ${jumpTitle(language, targetIndex, lines.length)}`}
                  on:pointerdown={(event) => jumpConnections.start(event, row.key)}
                  on:keydown={(event) => moveJumpWithKeyboard(event, row.key, targetIndex)}
                >{row.instruction.jumpLabel}</button>
              {/if}
            {/if}
          {/if}
        </div>
      {/each}
      {#if rows.length}
        <div class="program-end-dropzone" data-testid="program-drop-end" aria-hidden="true">{t(language, 'dropCommand')}</div>
      {/if}
      {#if hasJumps}
        <JumpConnections bind:this={jumpConnections} instructions={labelledInstructions} {lines} hidden={dragged !== null} onTarget={retargetJump} />
      {/if}
    </div>
    <div class="workflow-actions">
      <button
        type="button"
        class="secondary-button clear-program"
        data-testid="clear-program"
        data-message-id="clearProgram"
        on:click={clearProgram}
        disabled={!program.instructions.length && !programComments.length}
      >
        <Trash2 size={16} aria-hidden="true" data-testid="clear-program-icon" />
        {t(language, 'clearProgram')}
      </button>
      <button
        type="button"
        class="secondary-button copy-program"
        class:copied={copyStatus === 'programCopied'}
        data-testid="copy-program"
        data-message-id="copyProgram"
        aria-label={t(language, 'copyProgram')}
        title={t(language, 'copyProgram')}
        aria-busy={copyStatus === 'copying'}
        on:click={copyProgram}
        disabled={!program.instructions.length && !programComments.length && !Object.keys(program.memoryNames ?? {}).length}
      >
        {#if copyStatus === 'programCopied'}
          <Check size={16} aria-hidden="true" />
        {:else}
          <Copy size={16} aria-hidden="true" />
        {/if}
      </button>
    </div>
    <p class="copy-status" class:copy-error={copyMessage === 'programCopyFailed'} role="status" data-testid="copy-program-status" data-message-id={copyMessage}>{copyMessage ? t(language, copyMessage) : ''}</p>
    </div>
  </div>
</section>

{#if commentEditor}
  <TextEditDialog
    {language}
    title={t(language, 'editComment')}
    initial={commentEditor.comment.text}
    limit={commentLimit}
    onSave={saveComment}
    onCancel={dismissComment}
    onRemove={commentEditor.slot === undefined ? removeComment : undefined}
  />
{/if}

<style>
  .editor-actions { gap: 3px; }
  .icon-button { padding: 4px 8px; font-size: 1.2rem; }
  .workflow-toggle, .workflow-drag-handle { display: none; place-items: center; padding: 0; color: var(--cream); background: #213231; border: 1px solid var(--line); border-radius: 7px; }
  .workflow-toggle { flex: 0 0 34px; width: 34px; height: 34px; }
  .workflow-toggle:hover { border-color: var(--gold); }
  .workflow-drag-handle { width: 28px; height: 28px; color: var(--muted); cursor: grab; touch-action: none; }
  .workflow-drag-handle:active { cursor: grabbing; }
  .workflow-content { display: grid; grid-template-rows: 1fr; opacity: 1; transition: grid-template-rows .2s ease, opacity .16s ease; }
  .workflow-content-inner { min-height: 0; overflow: visible; }
  .workflow-content:not(.collapsed) .workflow-content-inner:has(:global([data-operand-picker] [aria-expanded='true'])) {
    overflow: visible;
  }
  .workflow-content.collapsed { grid-template-rows: 0fr; opacity: 0; }
  .workflow-title h2:not(.eyebrow) { margin: 5px 0 4px; font-size: 1.23rem; line-height: 1.2; }
  .editor-panel.minimized { padding: 4px 17px; }
  .editor-panel.minimized .panel-heading { min-height: 20px; padding: 0 42px 0 34px; }
  .editor-panel.minimized .editor-actions { display: none; }
  .editor-panel.minimized .workflow-title h2 { margin: 0; line-height: 20px; }
  .editor-panel.minimized .workflow-toggle { right: 7px; width: 20px; height: 20px; }
  .editor-panel.minimized .workflow-drag-handle { width: 18px; height: 18px; }
  .editor-panel.minimized .workflow-content { pointer-events: none; }
  @media (max-width: 1180px) {
    .panel-heading { position: relative; padding: 0 42px 0 34px; }
    .workflow-drag-handle { position: absolute; top: 5px; left: 0; display: grid; }
    .workflow-toggle { display: grid; }
    .editor-panel .workflow-toggle { position: absolute; top: 0; right: 0; }
    .editor-panel.minimized .workflow-drag-handle { top: 1px; }
    .editor-panel.minimized .workflow-toggle { top: 0; }
  }
  @media (max-width: 760px) {
    .workflow-drag-handle { display: none; }
    .editor-panel .panel-heading, .editor-panel.minimized .panel-heading { padding-left: 0; }
  }
  .command-palette { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 6px; margin: 15px 0; position: sticky; top: 0; z-index: 2; padding: 0 5px; background: transparent; }
  .command-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
  .command-chip, .drag-handle {
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .command-chip {
    padding: 7px 8px;
    color: #d6e5d7;
    background: #304746;
    border: 1px solid #47625d;
    border-radius: 5px;
    font: .65rem 'DM Mono', monospace;
    cursor: grab;
  }
  @media (min-width: 1181px) {
    .command-palette { top: 8px; background: #1b2929; box-shadow: 0 0 0 8px #1b2929; }
    .program-list :focus-visible { scroll-margin-top: 100px; }
  }
  .command-chip:hover { color: #162123; background: var(--mint); }
  .program-list { position: relative; min-height: 130px; padding: 5px; background: #121d1e; border-radius: 8px; }
  .has-jumps { padding-right: 72px; }
  /* Keep the native drop target stable while the preview moves the rows. */
  .dragging > * { pointer-events: none; }
  .program-line {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-height: 39px;
    padding: 5px 7px 5px 2px;
    border: 1px solid transparent;
    border-bottom-color: #283939;
    border-radius: 5px;
    transition: opacity .14s, background-color .14s;
  }
  .program-line[draggable='true'] { cursor: grab; }
  .active-line {
    background: #3d392a;
    border-color: #9c7d4d;
    box-shadow: inset 3px 0 var(--gold);
  }
  .active-line .line-number, .active-line .instruction-name { color: #ffdc97; }
  .playhead { position: absolute; right: -5px; visibility: hidden; color: var(--gold); }
  .active-line .playhead { visibility: visible; }
  .drag-source { opacity: .38; }
  .drop-preview {
    border: 1px dashed var(--mint);
    background: #304b41;
    opacity: .66;
    animation: preview-in .14s ease-out;
  }
  @keyframes preview-in { from { opacity: .25; } }
  .program-end-dropzone {
    display: grid;
    place-items: center;
    min-height: 29px;
    color: #91aaa2;
    border: 1px dashed #3d5752;
    border-radius: 5px;
    margin-top: 4px;
    font: .62rem 'DM Mono', monospace;
  }
  .drag-handle {
    flex: 0 0 24px;
    display: grid;
    place-items: center;
    min-height: 26px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: #94aea5;
    font: 1.05rem / 1 system-ui, sans-serif;
    cursor: grab;
  }
  .drag-handle:hover, .drag-handle:focus-visible { background: #293d39; color: var(--ink); }
  .drag-handle:active, .command-chip:active { cursor: grabbing; }
  .jump-handle {
    position: absolute;
    left: 100%;
    top: 50%;
    z-index: 1;
    transform: translateY(-50%);
    width: 25px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--jump-color);
    border-radius: 50%;
    color: var(--jump-color);
    font: 700 .72rem ui-monospace, monospace;
    background: color-mix(in srgb, var(--jump-color) 12%, #182625);
    touch-action: none;
    cursor: grab;
  }
  .jump-handle:hover, .jump-handle:active { background: color-mix(in srgb, var(--jump-color) 24%, #182625); }
  .jump-handle:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .jump-handle:active { cursor: grabbing; }
  .jump-handle.unlinked { border-color: var(--danger); color: var(--danger); }
  .line-number { position: relative; display: flex; align-items: center; gap: 4px; width: 27px; color: #91a7a0; font: .68rem 'DM Mono', monospace; }
  button.line-number { min-height: 26px; padding: 0; border: 0; border-radius: 4px; background: transparent; }
  button.line-number:hover, button.line-number:focus-visible { background: #293d39; color: var(--ink); }
  .breakpoint-dot { flex: 0 0 8px; height: 8px; border: 1px solid #718c84; border-radius: 50%; }
  .line-number[aria-pressed="true"] .breakpoint-dot { background: #ff8876; border-color: #ff8876; }
  .halted-line { background: #49302c; border-color: #ff8876; box-shadow: inset 3px 0 #ff8876; }
  .halted-line .breakpoint-dot { outline: 1px solid #ffd1c6; outline-offset: 2px; }
  .instruction-name { flex: 1; color: var(--cream); font: .74rem 'DM Mono', monospace; }
  .comment-line { background: #1a2928; }
  .comment-display {
    flex: 1;
    min-width: 0;
    padding: 4px 0;
    overflow: hidden;
    color: #b8c8c0;
    background: transparent;
    border: 0;
    font: .7rem/1.4 ui-monospace, monospace;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: text;
  }
  .comment-display:hover { color: var(--cream); }
  .comment-preview { flex: 1; color: #b8c8c0; font: .7rem 'DM Mono', monospace; }
  .preview-operand {
    width: 66px;
    padding: 4px 7px;
    color: var(--mint);
    background: #223331;
    border: 1px solid #46615b;
    border-radius: 4px;
    font: .8rem 'DM Mono', monospace;
  }
  .remove-line { padding: 0 5px; font-size: 1.1rem; }
  .empty-program { pointer-events: none; padding: 25px 14px; color: #91aaa2; text-align: center; font-size: .8rem; line-height: 1.5; border: 1px dashed #3d5752; border-radius: 5px; }
  .reduced .program-line { transition: none; }
  .reduced .drop-preview { animation: none; }
  .workflow-actions { display: flex; gap: 7px; margin-top: 9px; }
  .clear-program { display: flex; flex: 1; align-items: center; justify-content: center; gap: 7px; }
  .copy-program { display: grid; flex: 0 0 38px; place-items: center; padding: 0; }
  .copy-program.copied { color: var(--mint); }
  .copy-status { margin: 0; color: var(--mint); font-size: .75rem; }
  .copy-status:not(:empty) { margin-top: 6px; }
  .copy-status.copy-error { color: var(--danger); }
</style>
