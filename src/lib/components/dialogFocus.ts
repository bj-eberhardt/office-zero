export function trapDialogTab(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !(event.currentTarget instanceof HTMLDialogElement)) return;
  const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), details > summary'));
  const active = controls.find((control) => control === document.activeElement);
  const edge = event.shiftKey ? controls[0] : controls.at(-1);
  // Use native tab order within the dialog, but keep the wrap inside its controls.
  if (active && active !== edge) return;

  event.preventDefault();
  const next = event.shiftKey ? controls.at(-1) : controls[0];
  next?.focus();
}
