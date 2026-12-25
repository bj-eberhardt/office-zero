<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import Grip from '@lucide/svelte/icons/grip';
  import PanelTopClose from '@lucide/svelte/icons/panel-top-close';
  import PanelTopOpen from '@lucide/svelte/icons/panel-top-open';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { flip } from 'svelte/animate';
  import { onDestroy, tick } from 'svelte';
  import { serializeProgramText } from '#lib/core/programText';
  import { formatMemoryOperand, needsMemoryOperand } from '#lib/core/types';
  import type { Instruction, Language, MemoryOperand, OpCode, Program, ProgramComment, ProgramSnapshot } from '#lib/core/types';
  import { isJump, jumpTargetIndex, withJumpLabels } from '#lib/core/jumpTargets';
  import { descriptionFor, labelFor, t } from '#lib/content/i18n';
  import type { WalkthroughInstruction } from '#lib/content/walkthroughExercise';
  import CommandGuide from './CommandGuide.svelte';
  import { trapDialogTab } from './dialogFocus';
  import JumpConnections from './JumpConnections.svelte';
  import { jumpColor } from './jumpColors';
  import MemorySlotPicker from './MemorySlotPicker.svelte';

  export let program: Program;
  export let availableOps: OpCode[] = [];
  export let memorySlots: number[] = [];
  export let allowIndirect = false;
  export let activeInstructionId: string | null = null;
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
  let jumpConnections: JumpConnections;
  let workflowMinimized = false;
  $: if (walkthroughActive) workflowMinimized = false;
  let copyStatus: 'copying' | 'programCopied' | 'programCopyFailed' | null = null;
  let copyFeedbackTimer: ReturnType<typeof setTimeout>;
  let commentEditor: { comment: ProgramComment; isNew: boolean; trigger: HTMLButtonElement } | null = null;
  let commentDraft = '';
  let commentDialog: HTMLDialogElement;
  let commentTextarea: HTMLTextAreaElement;
  let addCommentButton: HTMLButtonElement;
  let editorHeading: HTMLHeadingElement;
  $: undoStack = program.editHistory?.undo ?? [];
  $: redoStack = program.editHistory?.redo ?? [];
  $: programComments = program.comments ?? [];
  $: labelledInstructions = withJumpLabels(program.instructions);
  $: hasJumps = labelledInstructions.some(({ op }) => isJump(op));
  $: copyMessage = copyStatus === 'copying' ? null : copyStatus;

  onDestroy(() => {
    copyStatus = null;
    clearTimeout(copyFeedbackTimer);
  });

  function defaultOperand(op: OpCode) {
    if (!needsMemoryOperand(op)) return undefined;
    const operand = practiceInstruction?.op === op ? practiceInstruction.operand : undefined;
    return typeof operand === 'number' ? operand : memorySlots[0];
  }

  function currentOrder() {
    const instructions = labelledInstructions;
    return instructions.map((instruction) => {
      if (!isJump(instruction.op)) return instruction;
      const target = instructions[jumpTargetIndex(instructions, instruction.operand)];
      return target && target.id !== instruction.operand ? { ...instruction, operand: target.id } : instruction;
    });
  }

  function snapshot(instructions = program.instructions, comments = programComments): ProgramSnapshot {
    return {
      instructions: instructions.map((instruction) => ({ ...instruction })),
      comments: comments.map((comment) => ({ ...comment })),
    };
  }

  function applyEdit(instructions: Instruction[], comments: ProgramComment[], undo: ProgramSnapshot[], redo: ProgramSnapshot[]) {
    onChange({ ...program, instructions, comments, editHistory: { undo, redo }, updatedAt: Date.now() });
  }

  function commit(instructions: Instruction[], comments = programComments) {
    applyEdit(withJumpLabels(instructions), comments, [...undoStack, snapshot()], []);
  }

  $: baseRows = editorRows(labelledInstructions, programComments, null, null);
  $: rows = editorRows(labelledInstructions, programComments, dragged, dropIndex);

  function editorRows(instructions: Instruction[], comments: ProgramComment[], item: Dragged | null, slot: number | null): EditorRow[] {
    const result: EditorRow[] = [];
    for (let index = 0; index < instructions.length; index += 1) {
      const instruction = instructions[index];
      for (const comment of comments.filter(({ beforeInstructionId }) => beforeInstructionId === instruction.id)) {
        result.push({ key: comment.id, kind: 'comment', comment, index: result.length, line: null, preview: false });
      }
      result.push({ key: instruction.id, kind: 'instruction', instruction, index: result.length, instructionIndex: index, line: index + 1, preview: false });
    }
    for (const comment of comments.filter(({ beforeInstructionId }) => beforeInstructionId === undefined)) {
      result.push({ key: comment.id, kind: 'comment', comment, index: result.length, line: null, preview: false });
    }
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

  function add(op: OpCode, index = program.instructions.length) {
    if (!availableOps.includes(op)) return;
    const next = currentOrder();
    const instruction: Instruction = { id: crypto.randomUUID(), op, operand: defaultOperand(op) };
    next.splice(index, 0, instruction);
    if (isJump(op)) instruction.operand = next[0].id;
    commit(next);
  }

  function remove(index: number) {
    const next = currentOrder();
    const [removed] = next.splice(index, 1);
    const comments = programComments.filter(({ beforeInstructionId }) => beforeInstructionId !== removed.id);
    for (const comment of programComments.filter(({ beforeInstructionId }) => beforeInstructionId === removed.id)) {
      const preferredAnchor = next[index]?.id;
      const beforeInstructionId = comments.some(({ beforeInstructionId: anchor }) => anchor === preferredAnchor)
        ? firstFreeAnchor(comments, next)
        : preferredAnchor;
      comments.push({ ...comment, beforeInstructionId });
    }
    commit(next, comments);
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
      await navigator.clipboard.writeText(serializeProgramText(program.instructions, programComments));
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

  async function openComment(comment: ProgramComment, trigger: HTMLButtonElement, isNew = false) {
    const editor = { comment, trigger, isNew };
    commentEditor = editor;
    commentDraft = Array.from(comment.text).slice(0, 12).join('');
    await tick();
    if (commentEditor !== editor || !commentDialog?.isConnected || commentDialog.open) return;
    commentDialog.showModal();
    commentTextarea.focus();
  }

  async function dismissComment() {
    if (!commentEditor) return;
    const { comment, trigger } = commentEditor;
    commentDialog.close();
    commentEditor = null;
    await tick();
    if (!editorHeading?.isConnected || commentEditor) return;

    const savedComment = list.querySelector<HTMLButtonElement>(`[data-comment-id="${CSS.escape(comment.id)}"] .comment-display`);
    const target = [trigger, addCommentButton, savedComment].find((button) =>
      button?.isConnected && !button.disabled && !button.closest('[inert]') && button.getClientRects().length > 0);
    (target ?? editorHeading).focus();
    onDialogDismiss?.();
  }

  function commitComments(comments: ProgramComment[]) {
    applyEdit(program.instructions, comments, [...undoStack, snapshot()], []);
  }

  function saveComment() {
    if (!commentEditor || !commentDraft.trim()) return;
    const { comment, isNew } = commentEditor;
    if (isNew) {
      commitComments([...programComments, { ...comment, text: commentDraft }]);
    } else if (comment.text !== commentDraft) {
      commitComments(programComments.map((entry) => entry.id === comment.id ? { ...entry, text: commentDraft } : entry));
    }
    void dismissComment();
  }

  function removeComment() {
    if (!commentEditor || commentEditor.isNew) return;
    const commentId = commentEditor.comment.id;
    commitComments(programComments.filter(({ id }) => id !== commentId));
    void dismissComment();
  }

  function deleteComment(id: string) {
    if (!programComments.some((comment) => comment.id === id)) return;
    commit(labelledInstructions, programComments.filter((comment) => comment.id !== id));
  }

  function firstFreeAnchor(comments: ProgramComment[], instructions: Instruction[]) {
    const anchors = [undefined, ...instructions.map(({ id }) => id)];
    return anchors.find((anchor) => !comments.some(({ beforeInstructionId }) => beforeInstructionId === anchor));
  }

  function hasFreeCommentPosition(comments: ProgramComment[], instructions: Instruction[]) {
    return comments.length < instructions.length + 1;
  }

  function addComment() {
    addCommentAt(firstFreeAnchor(programComments, currentOrder()));
  }

  function addCommentAt(beforeInstructionId: string | undefined) {
    if (!hasFreeCommentPosition(programComments, program.instructions)) return;
    if (programComments.some(({ beforeInstructionId: anchor }) => anchor === beforeInstructionId)) {
      beforeInstructionId = firstFreeAnchor(programComments, currentOrder());
    }
    const comment: ProgramComment = { id: crypto.randomUUID(), text: '', beforeInstructionId };
    void openComment(comment, addCommentButton, true);
  }

  function undo() {
    const previous = undoStack.at(-1);
    if (!previous) return;
    applyEdit(previous.instructions, previous.comments, undoStack.slice(0, -1), [...redoStack, snapshot()]);
  }

  function redo() {
    const next = redoStack.at(-1);
    if (!next) return;
    applyEdit(next.instructions, next.comments, [...undoStack, snapshot()], redoStack.slice(0, -1));
  }

  function move(id: string, slot: number) {
    const source = program.instructions.findIndex((instruction) => instruction.id === id);
    const destination = slot > source ? slot - 1 : slot;
    if (source < 0 || source === destination) return;
    const next = currentOrder();
    const [instruction] = next.splice(source, 1);
    next.splice(destination, 0, instruction);
    commit(next);
  }

  function moveComment(id: string, slot: number) {
    const comment = programComments.find((entry) => entry.id === id);
    if (!comment) return;
    const source = baseRows.findIndex(({ key }) => key === id);
    const remainingRows = baseRows.filter(({ key }) => key !== id);
    const destination = Math.max(0, Math.min(remainingRows.length, slot > source ? slot - 1 : slot));
    const target = remainingRows[destination];
    const anchor = target?.kind === 'instruction'
      ? target.key
      : target?.kind === 'comment'
        ? target.comment.beforeInstructionId
        : undefined;
    const occupiedComment = programComments.find((entry) => entry.id !== id && entry.beforeInstructionId === anchor);
    if (!occupiedComment && anchor === comment.beforeInstructionId) return;
    const comments = programComments.map((entry) => {
      if (entry.id === id) return { ...entry, beforeInstructionId: anchor };
      if (occupiedComment && entry.id === occupiedComment.id) return { ...entry, beforeInstructionId: comment.beforeInstructionId };
      return entry;
    });
    commit(labelledInstructions, comments);
  }

  function retargetJump(source: string, target: string) {
    const instruction = program.instructions.find(({ id }) => id === source);
    if (!instruction || !isJump(instruction.op) || instruction.operand === target
      || !program.instructions.some(({ id }) => id === target)) return;
    commit(labelledInstructions.map((entry) => entry.id === source ? { ...entry, operand: target } : entry));
  }

  function moveJumpWithKeyboard(event: KeyboardEvent, source: string, index: number) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const next = index < 0 ? 0 : index + (event.key === 'ArrowUp' ? -1 : 1);
    const target = program.instructions[next];
    if (target) retargetJump(source, target.id);
  }

  function jumpTitle(language: Language, index: number) {
    return index < 0
      ? `${t(language, 'jumpTargetMissing')} · ${t(language, 'moveJumpTarget')}`
      : `${t(language, 'jumpTargetBeforeLine', { line: index + 1 })} · ${t(language, 'moveJumpTarget')}`;
  }

  function startDrag(event: DragEvent, item: Dragged) {
    if (!event.dataTransfer) return;
    if (item.kind.startsWith('move-') && event.target instanceof Element && event.target.closest('[data-operand-picker], .remove-line, .jump-handle')) {
      event.preventDefault();
      return;
    }
    dropMidpoints = Array.from(list.querySelectorAll<HTMLElement>('[data-row-position]'), (row) => {
      const position = Number(row.dataset.rowPosition);
      return [
        position,
        row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop + row.offsetHeight / 2,
      ] as const;
    }).sort(([left], [right]) => left - right).map(([, midpoint]) => midpoint);
    dragged = item;
    dropIndex = null;
    event.dataTransfer.effectAllowed = item.kind.startsWith('new-') ? 'copy' : 'move';
    event.dataTransfer.setData('text/plain', 'id' in item ? item.id : item.kind === 'new-command' ? item.op : 'comment');
    if (item.kind.startsWith('move-') && event.currentTarget instanceof HTMLElement) {
      const row = event.currentTarget.closest('.program-line');
      if (row) event.dataTransfer.setDragImage(row, 14, row.getBoundingClientRect().height / 2);
    }
  }

  function clearDrag() {
    dragged = null;
    dropIndex = null;
    dropMidpoints = [];
  }

  function slotAt(event: DragEvent) {
    const pointerY = event.clientY - list.getBoundingClientRect().top + list.scrollTop;
    for (const [index, midpoint] of dropMidpoints.entries()) {
      if (pointerY < midpoint) return index;
    }
    return dropMidpoints.length;
  }

  function handleDragOver(event: DragEvent) {
    if (!dragged) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = dragged.kind.startsWith('new-') ? 'copy' : 'move';
    dropIndex = slotAt(event);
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
    const slot = slotAt(event);
    if (dragged.kind === 'new-command') {
      const instructionIndex = baseRows.slice(0, slot).filter(({ kind }) => kind === 'instruction').length;
      add(dragged.op, instructionIndex);
    } else if (dragged.kind === 'new-comment') {
      if (hasFreeCommentPosition(programComments, program.instructions)) {
        const anchor = baseRows.slice(slot).find(({ kind }) => kind === 'instruction')?.key
          ?? firstFreeAnchor(programComments, currentOrder());
        addCommentAt(anchor);
      }
    } else if (dragged.kind === 'move-instruction') {
      const instructionIndex = baseRows.slice(0, slot).filter(({ kind }) => kind === 'instruction').length;
      move(dragged.id, instructionIndex);
    } else moveComment(dragged.id, slot);
    clearDrag();
  }

  function moveWithKeyboard(event: KeyboardEvent, id: string) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const index = program.instructions.findIndex((instruction) => instruction.id === id);
    if (event.key === 'ArrowUp' && index > 0) move(id, index - 1);
    if (event.key === 'ArrowDown' && index < program.instructions.length - 1) move(id, index + 2);
  }

  function updateCommentDraft(event: Event) {
    const textarea = event.currentTarget as HTMLTextAreaElement;
    commentDraft = Array.from(textarea.value.replace(/[\r\n]+/g, ' ')).slice(0, 12).join('');
    textarea.value = commentDraft;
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
      <div class="command-palette" role="group" aria-label={t(language, 'commands')}>
      <div class="command-buttons">
        {#each availableOps as op}
          <button class="command-chip" data-testid={`command-${op}`} data-walkthrough-anchor={op} draggable="true" on:dragstart={(event) => startDrag(event, { kind: 'new-command', op })} on:dragend={clearDrag} on:click={() => add(op)} title={descriptionFor(language, op)}>
            {labelFor(op)}
          </button>
        {/each}
        <button
          class="command-chip comment-command"
          data-testid="command-comment"
          type="button"
          draggable="true"
          bind:this={addCommentButton}
          aria-haspopup="dialog"
          disabled={!hasFreeCommentPosition(programComments, program.instructions)}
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
          draggable={!row.preview}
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
                data-testid="instruction-handle"
                draggable="true"
                aria-label={`${row.line} · ${labelFor(row.instruction.op)} · ${t(language, 'moveInstruction')}`}
                title={t(language, 'moveInstruction')}
                on:keydown={(event) => moveWithKeyboard(event, row.key)}
              >⠿</button>
            {/if}
            <span class="line-number">
              <span class="playhead" aria-hidden="true">▸</span>{row.line === null ? '—' : String(row.line).padStart(2, '0')}
            </span>
            <span class="instruction-name">{labelFor(row.instruction.op)}</span>
            {#if row.preview}
              {#if needsMemoryOperand(row.instruction.op)}
                <span class="preview-operand">{formatMemoryOperand(typeof row.instruction.operand !== 'string' ? row.instruction.operand : undefined, !allowIndirect)}</span>
              {/if}
            {:else}
              {#if needsMemoryOperand(row.instruction.op)}
                <MemorySlotPicker
                  slots={memorySlots}
                  operand={typeof row.instruction.operand !== 'string' ? row.instruction.operand : undefined}
                  {allowIndirect}
                  {language}
                  label={t(language, 'operandForLine', { line: program.instructions.findIndex(({ id }) => id === row.key) + 1 })}
                  onSelect={(operand) => updateOperand(row.key, operand)}
                />
              {/if}
              <button class="remove-line" on:click={() => remove(program.instructions.findIndex(({ id }) => id === row.key))} aria-label={t(language, 'removeLine', { line: program.instructions.findIndex(({ id }) => id === row.key) + 1 })}>×</button>
              {#if isJump(row.instruction.op)}
                {@const targetIndex = jumpTargetIndex(program.instructions, row.instruction.operand)}
                <button
                  type="button"
                  class="jump-handle"
                  class:unlinked={targetIndex < 0}
                  data-testid="jump-handle"
                  data-jump-label={row.instruction.jumpLabel}
                  style:--jump-color={jumpColor(row.instruction.jumpLabel)}
                  aria-label={`${row.instruction.jumpLabel} · ${jumpTitle(language, targetIndex)}`}
                  title={`${row.instruction.jumpLabel} · ${jumpTitle(language, targetIndex)}`}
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
        <JumpConnections bind:this={jumpConnections} instructions={labelledInstructions} hidden={dragged !== null} onTarget={retargetJump} />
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
        disabled={!program.instructions.length && !programComments.length}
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
  <dialog
    bind:this={commentDialog}
    class="comment-dialog"
    data-testid="comment-dialog"
    aria-labelledby="comment-dialog-title"
    on:cancel|preventDefault={dismissComment}
    on:keydown={trapDialogTab}
  >
    <h2 id="comment-dialog-title">{t(language, 'editComment')}</h2>
    <textarea
      bind:this={commentTextarea}
      data-testid="comment-dialog-textarea"
      aria-label={t(language, 'editComment')}
      placeholder={t(language, 'commentPlaceholder')}
      rows="6"
      value={commentDraft}
      on:input={updateCommentDraft}
    ></textarea>
    <div class="comment-character-count" data-testid="comment-character-count">{t(language, 'commentCharacterCount', { count: Array.from(commentDraft).length })}</div>
    <div class="comment-dialog-actions">
      {#if !commentEditor.isNew}
        <button type="button" class="secondary-button" data-testid="delete-comment" on:click={removeComment}>{t(language, 'removeComment')}</button>
      {/if}
      <button type="button" class="secondary-button" data-testid="cancel-comment" on:click={dismissComment}>{t(language, 'cancelComment')}</button>
      <button type="button" class="primary-button" data-testid="save-comment" disabled={!commentDraft.trim()} on:click={saveComment}>{t(language, 'saveComment')}</button>
    </div>
  </dialog>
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
  .workflow-content-inner { min-height: 0; overflow: hidden; }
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
  .command-palette { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 6px; margin: 15px 0; }
  .command-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
  .command-chip {
    padding: 7px 8px;
    color: #d6e5d7;
    background: #304746;
    border: 1px solid #47625d;
    border-radius: 5px;
    font: .65rem 'DM Mono', monospace;
    cursor: grab;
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
  .playhead { visibility: hidden; color: var(--gold); }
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
  .line-number { display: flex; align-items: center; gap: 3px; width: 27px; color: #91a7a0; font: .68rem 'DM Mono', monospace; }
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
  .comment-dialog::backdrop { background: rgb(5 12 13 / 78%); }
  .comment-dialog {
    box-sizing: border-box;
    margin: auto;
    max-height: calc(100dvh - 40px);
    width: min(520px, calc(100% - 40px));
    padding: 22px;
    color: var(--cream);
    background: #1c2a29;
    border: 1px solid #52645d;
    border-radius: 12px;
    box-shadow: 0 18px 70px rgb(0 0 0 / 55%);
    overflow: auto;
  }
  .comment-dialog h2 { margin: 0 0 12px; font-size: 1.15rem; }
  .comment-dialog textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 150px;
    padding: 10px;
    color: var(--ink);
    background: #121d1e;
    border: 1px solid var(--line);
    border-radius: 6px;
    font: .85rem/1.5 ui-monospace, monospace;
    resize: vertical;
  }
  .comment-character-count { margin-top: 5px; color: var(--muted); font: .68rem 'DM Mono', monospace; text-align: right; }
  .comment-dialog-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 14px; }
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
