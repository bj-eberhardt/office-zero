import { describe, expect, it } from 'vitest';
import { parseProgramText, serializeProgramText } from './programText';
import { jumpTargetIndex } from './jumpTargets';
import type { Instruction, OpCode, ProgramComment } from './types';

const ops: OpCode[] = ['input', 'output', 'store', 'load', 'add', 'sub', 'jump', 'jumpZero', 'jumpNegative', 'bumpUp', 'bumpDown', 'mod', 'jumpEmpty'];

describe('Office Zero program text', () => {
  it('round-trips memory names independently of executable rows', () => {
    const parsed = parseProgramText('MEM 5 Zähler\nLOAD 2\nMEM 2  a -- b  ', ops, { memorySlots: [2, 5] });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.instructions).toHaveLength(1);
    const source = serializeProgramText(parsed.instructions, parsed.comments, parsed.memoryNames);
    expect(source).toContain('MEM 2 a -- b\nMEM 5 Zähler\n\n    LOAD 2');
    expect(parseProgramText(source, ops)).toMatchObject({ memoryNames: { 2: 'a -- b', 5: 'Zähler' } });
  });

  it.each([
    ['MEM 3 x', 'invalid-operand'],
    ['MEM 2', 'missing-name'],
    ['MEM 2 abcdefg', 'long-name'],
    ['MEM 2 x\nMEM 02 y', 'duplicate-address'],
  ])('reports invalid metadata in %s', (source, code) => {
    const result = parseProgramText(source, ops, { memorySlots: [2] });
    expect(result).toEqual({ ok: false, error: { code, line: source.split('\n').length } });
  });

  it('round-trips direct and indirect addresses with jump labels', () => {
    const source = 'a:\nINPUT\nSTORE 0\nLOAD [0]\nADD [1]\nSUB [1]\nBUMP UP [0]\nBUMP DOWN [0]\nSTORE [1]\nMOD [1]\nJUMP EMPTY a\nJUMP a';
    const parsed = parseProgramText(source, ops, { allowIndirect: true, memorySlots: [0, 1] });
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.instructions[1].operand).toBe(0);
    expect(parsed.instructions[2].operand).toEqual({ mode: 'indirect', slot: 0 });
    const exported = serializeProgramText(parsed.instructions);
    expect(exported).toContain('STORE [1]');
    const imported = parseProgramText(exported, ops, { allowIndirect: true, memorySlots: [0, 1] });
    if (!imported.ok) throw new Error(imported.error.code);
    expect(serializeProgramText(imported.instructions)).toBe(exported);
  });

  it('round-trips commands and distinct labels pointing at the same target', () => {
    const instructions: Instruction[] = ops.map((op, index) => ({
      id: `row-${index}`, op, operand: index < 2 ? undefined : op.startsWith('jump') ? 'row-0' : 0,
    }));
    const text = serializeProgramText(instructions);
    expect(text.split('\n')[0]).toBe('-- OFFICE ZERO | WORKFLOW FILE --');
    expect(text).toContain('a:\nb:\nc:\nd:\n    INPUT');
    expect(text.split('\n').filter((line) => line.startsWith('    ')).map((line) => line.trim())).toEqual([
      'INPUT', 'OUTPUT', 'STORE 0', 'LOAD 0', 'ADD 0', 'SUB 0', 'JUMP a', 'JUMP ZERO b',
      'JUMP NEGATIVE c', 'BUMP UP 0', 'BUMP DOWN 0', 'MOD 0', 'JUMP EMPTY d',
    ]);
    const result = parseProgramText(text, ops);
    if (!result.ok) throw new Error(result.error.code);
    expect(result.instructions.map(({ op }) => op)).toEqual(ops);
    for (const index of [6, 7, 8, 12]) {
      expect(jumpTargetIndex(result.instructions, result.instructions[index].operand)).toBe(0);
    }
    expect(serializeProgramText(result.instructions)).toBe(text);
  });

  it('accepts spaced command names and preserves a jump to a label named zero', () => {
    const parsed = parseProgramText('zero:\nload 0\nbump\tup 0\njump  zero zero\nJUMP zero', ops);
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.instructions.map(({ op }) => op)).toEqual(['load', 'bumpUp', 'jumpZero', 'jump']);
    for (const instruction of parsed.instructions.slice(2)) {
      expect(jumpTargetIndex(parsed.instructions, instruction.operand)).toBe(0);
    }
  });

  it('reads plain comments including numbers with BOM and CRLF', () => {
    const result = parseProgramText('\ufeff-- OFFICE ZERO | WORKFLOW FILE --\r\nCOMMENT hello\r\nINPUT\r\nCOMMENT 0\r\nOUTPUT\r\n', ops);
    expect(result).toMatchObject({ ok: true, instructions: [{ op: 'input' }, { op: 'output' }], comments: [
      { text: 'hello', beforeInstructionId: expect.any(String) }, { text: '0', beforeInstructionId: expect.any(String) },
    ] });
  });

  it('round-trips Unicode comments without encoding them or creating commands', () => {
    const instructions: Instruction[] = [
      { id: 'input', op: 'input' },
      { id: 'output', op: 'output' },
    ];
    const comments: ProgramComment[] = [
      { id: 'comment-input', beforeInstructionId: 'input', text: 'Paket ✓' },
      { id: 'comment-output', beforeInstructionId: 'output', text: 'deliver' },
    ];
    const exported = serializeProgramText(instructions, comments);
    expect(exported.split('\n').slice(2, 6)).toEqual([
      '    COMMENT Paket ✓', '    INPUT', '    COMMENT deliver', '    OUTPUT',
    ]);
    expect(exported).not.toContain('DEFINE COMMENT');
    const parsed = parseProgramText(exported, ops);
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.instructions).toHaveLength(2);
    expect(parsed.comments.map(({ text }) => text)).toEqual(['Paket ✓', 'deliver']);
    expect(serializeProgramText(parsed.instructions, parsed.comments)).toBe(exported);
  });

  it('preserves consecutive comments at a label and after the last instruction', () => {
    const parsed = parseProgramText('JUMP a\na:\nCOMMENT iterate\nCOMMENT out\nOUTPUT\nCOMMENT one\nCOMMENT two', ops);
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.comments.map(({ text }) => text)).toEqual(['iterate', 'out', 'one', 'two']);
    expect(parsed.instructions[0].operand).toBe(parsed.instructions[1].id);
    expect(serializeProgramText(parsed.instructions, parsed.comments)).toContain(
      'a:\n    COMMENT iterate\n    COMMENT out\n    OUTPUT\n    COMMENT one\n    COMMENT two\n'
    );
  });

  it('round-trips a comment after the final command', () => {
    const instructions: Instruction[] = [{ id: 'output', op: 'output' }];
    const comments: ProgramComment[] = [{ id: 'tail', text: 'End note' }];
    const exported = serializeProgramText(instructions, comments);
    expect(exported).toContain('    OUTPUT\n    COMMENT End note\n');
    const parsed = parseProgramText(exported, ops);
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.comments.map(({ text, beforeInstructionId }) => [text, beforeInstructionId])).toEqual([['End note', undefined]]);
    expect(serializeProgramText(parsed.instructions, parsed.comments)).toBe(exported);
  });

  it('preserves 20 Unicode characters in comments before and after commands', () => {
    const text = '1234567890123456789📦';
    const parsed = parseProgramText(`COMMENT ${text}\nINPUT\nCOMMENT ${text}`, ops);
    if (!parsed.ok) throw new Error('Expected valid program');
    expect(parsed.comments.map(comment => comment.text)).toEqual([text, text]);
    expect(serializeProgramText(parsed.instructions, parsed.comments)).toContain(`COMMENT ${text}\n    INPUT\n    COMMENT ${text}\n`);
  });

  it('ignores comments longer than 20 characters', () => {
    const parsed = parseProgramText('INPUT\nCOMMENT 123456789012345678901\nOUTPUT', ops);
    expect(parsed).toMatchObject({ ok: true, instructions: [{ op: 'input' }, { op: 'output' }], comments: [] });
  });

  it.each(['INBOX', 'OUTBOX', 'COPYTO 0', 'COPYFROM 0', 'JUMPZ a', 'JUMPN a', 'JUMPEMPTY a', 'BUMPUP 0', 'BUMPDN 0', 'DEFINE COMMENT 0'])(
    'rejects the old command %s', (source) => {
      expect(parseProgramText(source, ops)).toMatchObject({ ok: false, error: { code: 'unknown-command', line: 1 } });
    },
  );

  it('preserves separate labels between trailing comments and at the end', () => {
    const source = '    JUMP a\n    JUMP b\n    COMMENT one\na:\n    COMMENT two\nb:\n';
    const parsed = parseProgramText(source, ops);

    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(serializeProgramText(parsed.instructions, parsed.comments)).toContain(source);
    expect(parsed.instructions.map(({ operand }) => jumpTargetIndex(parsed.instructions, operand))).toEqual([2, 2]);
  });

  it.each([
    ['INPUT\nJUMP nowhere', 'unknown-label', 2],
    ['INPUT\nSTORE [0]', 'indirect-address', 2],
    ['INPUT\nSTORE 100', 'invalid-operand', 2],
    ['a:\nINPUT\na:\nOUTPUT', 'duplicate-label', 3],
    ['INPUT\nWHAT', 'unknown-command', 2],
  ])('reports code and line for invalid text %s', (text, code, line) => {
    expect(parseProgramText(text, ops)).toMatchObject({ ok: false, error: { code, line } });
  });

  it('rejects a known command unavailable in the current level', () => {
    expect(parseProgramText('INPUT\nSTORE 0', ['input', 'output'])).toMatchObject({
      ok: false, error: { code: 'unavailable-command', line: 2 },
    });
    expect(parseProgramText('INPUT\nJUMP NEGATIVE a', ['input', 'output'])).toMatchObject({
      ok: false, error: { code: 'unavailable-command', line: 2, token: 'JUMP NEGATIVE' },
    });
  });
});
