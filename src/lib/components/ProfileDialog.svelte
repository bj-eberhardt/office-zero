<script lang="ts">
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import Download from '@lucide/svelte/icons/download';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import { onMount, tick } from 'svelte';
  import { t } from '#lib/content/i18n';
  import { isCampaignLevelUnlocked, levels, levelText } from '#lib/content/levels';
  import type { Language, LevelConfig, Program } from '#lib/core/types';
  import { downloadFile } from '#lib/downloadFile';
  import LanguageFlag from './LanguageFlag.svelte';
  import { decodeProfileTransfer, encodeProfileTransfer, ProfileTransferError, suggestProfileName, type ProfileTransfer, type TransferWarnings } from '#lib/persistence/profileTransfer';
  import { MAX_PROFILE_NAME_LENGTH, type PlayerProfile, type ProfileListEntry, type ProfileSummary } from '#lib/persistence/profiles';
  import { ProfileStorageError } from '#lib/persistence/storage';

  export let language: Language;
  export let profiles: ProfileListEntry[];
  export let activeId: string | null;
  export let loading: boolean;
  export let loadError: boolean;
  export let onReload: () => void;
  export let onClose: () => void;
  export let onCreate: (name: string, language: Language) => Promise<void>;
  export let onSelect: (id: string) => Promise<void>;
  export let onDelete: (id: string) => Promise<void>;
  export let onExport: (id: string) => Promise<{ profile: PlayerProfile; programs: Program[] }>;
  export let onImport: (name: string, transfer: ProfileTransfer) => Promise<string>;

  type View = 'list' | 'create' | 'delete' | 'import';
  const transferErrors = {
    'file-read': 'profiles.fileReadError',
    'invalid-file': 'profiles.invalidFile',
    'unsupported-version': 'profiles.unsupportedVersion',
  } as const;
  const languageOptions = [
    { code: 'de', label: 'Deutsch' },
    { code: 'en', label: 'English' },
  ] as const;
  let mode: View = 'list';
  let lastView: View | undefined;
  let pending = false;
  let name = '';
  let newLanguage: Language = language;
  let target: ProfileSummary | null = null;
  let transfer: ProfileTransfer | null = null;
  let warnings: TransferWarnings | null = null;
  let importName = '';
  let returnTo: 'new-profile' | 'import-profile' | { action: 'select' | 'delete'; id: string } | null = null;
  let error: 'profiles.invalidName' | 'profiles.duplicateName' | 'profiles.missingProfile' | 'profiles.storageError'
    | typeof transferErrors[keyof typeof transferErrors] | null = null;
  let dialog: HTMLDialogElement;
  let heading: HTMLHeadingElement;
  let nameInput: HTMLInputElement;
  let cancelDelete: HTMLButtonElement;
  let newProfile: HTMLButtonElement;
  let retryButton: HTMLButtonElement;
  let importButton: HTMLButtonElement;
  let fileInput: HTMLInputElement;
  let importNameInput: HTMLInputElement;

  $: required = activeId === null;
  $: firstProfile = required && !loading && !loadError && profiles.length === 0;
  $: view = firstProfile && mode !== 'import' ? 'create' : mode;
  $: displayLanguage = view === 'create' ? newLanguage : language;
  $: sorted = [...profiles].sort((a, b) => a.name.localeCompare(b.name, language));
  $: formatDate = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' });
  $: completedCount = transfer ? Object.keys(transfer.progress).length : 0;
  $: unverifiedLevels = warnings?.unverifiedLevels.map((id) => {
    const level = levels.find((candidate) => candidate.id === id);
    return level ? levelText(level, language).title : id;
  }) ?? [];
  $: invalidName = error === 'profiles.invalidName' || error === 'profiles.duplicateName';
  $: if (view !== lastView) {
    lastView = view;
    void focusView(view);
  }

  onMount(() => {
    dialog.showModal();
    void focusView(view);
  });

  function summarizeProgress({ progress }: ProfileListEntry) {
    const completed = Object.keys(progress);
    const highest = levels.findLast((_, index) => isCampaignLevelUnlocked(index, completed)) ?? levels[0];
    let last: { level: LevelConfig; completedAt: number } | undefined;
    for (const level of levels) {
      const completion = progress[level.id];
      if (completion && (!last || completion.completedAt >= last.completedAt)) {
        last = { level, completedAt: completion.completedAt };
      }
    }
    return { highest, last };
  }

  async function focusView(current: View) {
    await tick();
    if (!dialog?.open || current !== view) return;
    if (returnTo) {
      const destination = returnTo;
      returnTo = null;
      const control = destination === 'new-profile' ? newProfile : destination === 'import-profile' ? importButton
        : Array.from(dialog.querySelectorAll<HTMLButtonElement>(`[data-${destination.action}-profile-id]`))
          .find((button) => button.getAttribute(`data-${destination.action}-profile-id`) === destination.id);
      if (control?.isConnected) {
        control.focus({ preventScroll: typeof destination === 'string' || destination.action === 'delete' });
        return;
      }
    }
    const preferred = current === 'create' ? nameInput : current === 'delete' ? cancelDelete
      : current === 'import' ? importNameInput : retryButton ?? dialog.querySelector<HTMLButtonElement>('[aria-current="true"]');
    (preferred ?? heading)?.focus({ preventScroll: true });
  }

  function startCreation() {
    error = null;
    warnings = null;
    name = '';
    newLanguage = language;
    mode = 'create';
  }

  function startDeletion(profile: ProfileSummary) {
    error = null;
    warnings = null;
    target = profile;
    mode = 'delete';
  }

  function back() {
    returnTo = view === 'import' ? 'import-profile' : view === 'create' ? 'new-profile'
      : target && { action: 'delete', id: target.id };
    error = null;
    target = null;
    transfer = null;
    warnings = null;
    mode = 'list';
  }

  function dismiss() {
    if (pending || (firstProfile && view !== 'import')) return;
    if (view !== 'list') back();
    else if (!required) {
      dialog.close();
      onClose();
    }
  }

  async function perform(action: () => Promise<void>, returnFocus?: HTMLButtonElement) {
    if (pending) return;
    pending = true;
    error = null;
    try {
      await action();
    } catch (failure) {
      if (failure instanceof ProfileStorageError) {
        if (failure.code === 'invalid-name') error = 'profiles.invalidName';
        if (failure.code === 'duplicate-name') error = 'profiles.duplicateName';
        if (failure.code === 'missing-profile') {
          error = 'profiles.missingProfile';
          mode = 'list';
          target = null;
          onReload();
        }
      } else if (failure instanceof ProfileTransferError) {
        error = transferErrors[failure.code];
      } else {
        console.error('Could not update profiles', failure);
        error = 'profiles.storageError';
      }
    } finally {
      pending = false;
      if (returnFocus) await tick();
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      else if (error) void focusView(view);
    }
  }

  async function confirmDeletion() {
    if (!target) return;
    const id = target.id;
    await perform(async () => {
      await onDelete(id);
      back();
    });
    if (view === 'create') void focusView('create');
  }

  function exportProfile(id: string, button: HTMLButtonElement) {
    warnings = null;
    return perform(async () => {
      const { profile, programs } = await onExport(id);
      const slug = profile.name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
      const { source, ...review } = encodeProfileTransfer(profile, programs);
      warnings = review;
      downloadFile(`office-zero-${slug || 'profile'}.json`, source, 'application/json');
    }, button);
  }

  async function readImportFile() {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    warnings = null;
    await perform(async () => {
      const source = await file.text().catch(() => { throw new ProfileTransferError('file-read'); });
      const { transfer: parsed, ...review } = decodeProfileTransfer(source);
      importName = suggestProfileName(parsed.name, profiles);
      transfer = parsed;
      warnings = review;
      mode = 'import';
    }, importButton);
  }

  async function confirmImport() {
    if (!transfer) return;
    const data = transfer;
    await perform(async () => {
      const id = await onImport(importName, data);
      transfer = null;
      warnings = null;
      returnTo = { action: 'select', id };
      mode = 'list';
    });
  }
</script>

<dialog
  bind:this={dialog}
  class="success-modal profile-dialog"
  class:profile-picker={view === 'list'}
  data-testid="profile-dialog"
  data-view={view}
  lang={displayLanguage}
  aria-labelledby="profile-title"
  on:cancel|preventDefault={dismiss}
>
  <header class="profile-heading">
    <h2 id="profile-title" tabindex="-1" bind:this={heading}>
      {t(displayLanguage, view === 'create' ? 'profiles.create' : view === 'delete' ? 'profiles.delete'
        : view === 'import' ? 'profiles.import' : 'profiles.title')}
    </h2>
    {#if view === 'list' && !required}
      <button type="button" class="profile-close" data-testid="close-profiles" aria-label={t(language, 'close')}
        title={t(language, 'close')} on:click={dismiss} disabled={pending}>
        <X size={20} aria-hidden="true" />
      </button>
    {/if}
  </header>
  <input type="file" accept=".json,application/json" bind:this={fileInput} on:change={readImportFile} hidden data-testid="profile-import-file" />
  {#if error && view !== 'list'}
    <p class="error-copy" role="alert" data-testid="profile-error" data-message-id={error}>{t(displayLanguage, error)}</p>
  {/if}
  {#if unverifiedLevels.length || warnings?.unverifiedGoals}
    <div class="profile-transfer-warning" role="status" data-testid="profile-transfer-warning"
      data-unverified-levels={unverifiedLevels.length} data-unverified-goals={warnings?.unverifiedGoals}>
      {#if unverifiedLevels.length}
        <p>{t(language, 'profiles.unverifiedLevels', { levels: new Intl.ListFormat(language).format(unverifiedLevels) })}</p>
      {/if}
      {#if warnings?.unverifiedGoals}
        <p>{t(language, 'profiles.unverifiedGoals', { count: warnings.unverifiedGoals })}</p>
      {/if}
    </div>
  {/if}
  {#if view === 'create'}
    <form data-testid={firstProfile ? 'required-profile-creation' : 'profile-creation'} on:submit|preventDefault={() => perform(() => onCreate(name, newLanguage))}>
      <label for="profile-name">{t(displayLanguage, 'profiles.name')}</label>
      <input id="profile-name" type="text" bind:this={nameInput} bind:value={name} required maxlength={MAX_PROFILE_NAME_LENGTH}
        data-testid="profile-name" aria-invalid={invalidName ? 'true' : undefined} disabled={pending} />
      <fieldset class="profile-language" disabled={pending}>
        <legend>{t(displayLanguage, 'profiles.language')}</legend>
        <div class="language-options">
          {#each languageOptions as option (option.code)}
            <label class="language-option" lang={option.code} title={option.label}>
              <input type="radio" name="profile-language" value={option.code} bind:group={newLanguage}
                aria-label={option.label} data-testid={`profile-language-${option.code}`} />
              <span><LanguageFlag language={option.code} /></span>
            </label>
          {/each}
        </div>
      </fieldset>
      <div class="modal-actions">
        {#if !firstProfile}
          <button type="button" class="secondary-button" data-testid="cancel-profile-creation" on:click={dismiss} disabled={pending}>{t(displayLanguage, 'profiles.cancel')}</button>
        {:else}
          <button type="button" class="secondary-button" data-testid="import-profile" bind:this={importButton}
            on:click={() => fileInput.click()} disabled={pending}>{t(displayLanguage, 'profiles.import')}</button>
        {/if}
        <button type="submit" class="primary-button" data-testid="create-profile" disabled={pending}>{t(displayLanguage, 'profiles.create')}</button>
      </div>
    </form>
  {:else if view === 'import' && transfer}
    <form data-testid="profile-import-preview" on:submit|preventDefault={confirmImport}>
      <label for="profile-import-name">{t(language, 'profiles.name')}</label>
      <input id="profile-import-name" type="text" bind:this={importNameInput} bind:value={importName} required maxlength={MAX_PROFILE_NAME_LENGTH}
        data-testid="profile-import-name" aria-invalid={invalidName ? 'true' : undefined} disabled={pending} />
      <p data-testid="profile-import-progress" data-completed-count={completedCount}>
        {t(language, 'profiles.importProgress', { count: completedCount })}
      </p>
      <div class="modal-actions">
        <button type="button" class="secondary-button" data-testid="cancel-profile-import" on:click={dismiss} disabled={pending}>{t(language, 'profiles.cancel')}</button>
        <button type="submit" class="primary-button" data-testid="confirm-profile-import" disabled={pending}>{t(language, 'profiles.import')}</button>
      </div>
    </form>
  {:else if view === 'delete' && target}
    <p>{t(language, 'profiles.confirmDeletion', { name: target.name })}</p>
    <div class="modal-actions">
      <button type="button" class="secondary-button" data-testid="cancel-profile-deletion" bind:this={cancelDelete} on:click={dismiss} disabled={pending}>{t(language, 'profiles.cancel')}</button>
      <button type="button" class="secondary-button delete-button" data-testid="confirm-profile-deletion" on:click={confirmDeletion} disabled={pending}>
        <Trash2 size={16} aria-hidden="true" />
        {t(language, 'profiles.delete')}
      </button>
    </div>
  {:else}
    <div class="profile-list-body" data-testid="profile-list-body">
    {#if error}
      <p class="error-copy" role="alert" data-testid="profile-error" data-message-id={error}>{t(language, error)}</p>
    {/if}
    {#if loading}
      <p role="status">{t(language, 'profiles.loading')}</p>
    {:else if loadError}
      <p class="error-copy" role="alert">{t(language, 'profiles.storageError')}</p>
      <button type="button" class="secondary-button" bind:this={retryButton} data-testid="retry-profiles" on:click={onReload}>{t(language, 'profiles.retry')}</button>
    {:else}
      <ul class="profile-list">
        {#each sorted as profile (profile.id)}
          {@const active = profile.id === activeId}
          {@const { highest, last } = summarizeProgress(profile)}
          <li class="profile-row" class:active data-testid="profile-card">
              <button type="button" class="select-profile" data-testid="select-profile" data-profile-name={profile.name} data-select-profile-id={profile.id}
                aria-labelledby={`profile-label-${profile.id}`}
                aria-describedby={last ? `profile-level-${profile.id} profile-date-${profile.id}` : `profile-level-${profile.id}`}
                aria-current={active ? 'true' : undefined} on:click={() => perform(() => onSelect(profile.id))} disabled={pending}>
                <span class="profile-details">
                  <span class="profile-identity">
                    <strong id={`profile-label-${profile.id}`}>{profile.name}</strong>
                    {#if active}<small aria-hidden="true">{t(language, 'profiles.active')}</small>{/if}
                  </span>
                  <span class="profile-chips" data-testid="profile-progress-chips">
                    <span class="profile-chip level-chip" id={`profile-level-${profile.id}`} title={t(language, 'profiles.highestLevel')}
                      data-testid="profile-highest-level" data-level-id={highest.id}>
                      <span class="chip-description">{t(language, 'profiles.highestLevel')} </span>
                      {t(language, 'profiles.levelChip', { level: String(highest.order).padStart(2, '0') })}
                    </span>
                    {#if last}
                      <time class="profile-chip date-chip" id={`profile-date-${profile.id}`} title={t(language, 'profiles.lastCompletion')}
                        data-testid="profile-completed-date" data-level-id={last.level.id} datetime={new Date(last.completedAt).toISOString()}>
                        <CalendarDays size={13} aria-hidden="true" />
                        <span class="chip-description">{t(language, 'profiles.lastCompletion')} </span>
                        {formatDate.format(last.completedAt)}
                      </time>
                    {/if}
                  </span>
                </span>
              </button>
              <div class="profile-row-actions">
                <button type="button" class="secondary-button profile-row-action export-profile" data-testid="export-profile" data-profile-name={profile.name}
                  aria-label={t(language, 'profiles.exportNamed', { name: profile.name })} title={t(language, 'profiles.exportNamed', { name: profile.name })}
                  on:click={(event) => exportProfile(profile.id, event.currentTarget)} disabled={pending}>
                  <Download size={18} aria-hidden="true" />
                </button>
                <button type="button" class="secondary-button delete-button profile-row-action delete-profile" data-testid="delete-profile" data-profile-name={profile.name}
                  data-delete-profile-id={profile.id} aria-label={t(language, 'profiles.deleteNamed', { name: profile.name })}
                  title={t(language, 'profiles.deleteNamed', { name: profile.name })}
                  on:click={() => startDeletion(profile)} disabled={pending}>
                  <Trash2 size={18} aria-hidden="true" data-testid="delete-profile-icon" />
                </button>
              </div>
          </li>
        {/each}
      </ul>
    {/if}
    </div>
    {#if !loading && !loadError}
      <footer class="profile-footer">
        <button type="button" class="secondary-button" data-testid="import-profile" bind:this={importButton}
          on:click={() => fileInput.click()} disabled={pending}>{t(language, 'profiles.import')}</button>
        <button type="button" class="primary-button" data-testid="new-profile" bind:this={newProfile} on:click={startCreation} disabled={pending}>{t(language, 'profiles.create')}</button>
      </footer>
    {/if}
  {/if}
</dialog>

<style>
  .profile-dialog { position: fixed; inset: 0; margin: auto; width: min(560px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); overflow: auto; }
  .profile-dialog::backdrop { background: rgb(5 12 13 / 80%); backdrop-filter: blur(5px); }
  h2 { margin-bottom: 1rem; }
  h2[tabindex="-1"]:focus { outline: none; }
  .profile-picker[open] {
    display: flex; flex-direction: column; padding: 0; height: fit-content; overflow: hidden;
    background: #192825; border-color: #587266; border-radius: 14px;
    box-shadow: 0 25px 90px rgb(0 0 0 / 55%);
  }
  .profile-picker::before { content: none; }
  .profile-picker .profile-heading {
    display: flex; flex: none; align-items: center; justify-content: space-between;
    gap: .75rem; min-height: 64px; padding: .5rem 1rem .5rem 1.25rem;
    border-bottom: 1px solid var(--line);
  }
  .profile-picker h2 { margin: 0; font-size: clamp(1.5rem, 5vw, 1.8rem); }
  .profile-close {
    display: grid; place-items: center; width: 44px; height: 44px; flex: none;
    padding: 0; border: 0; border-radius: 7px; color: var(--muted); background: transparent;
  }
  .profile-close:hover { color: var(--ink); background: #2a3d37; }
  .profile-list-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .profile-list-body > p, .profile-list-body > button { margin: 1rem 1.25rem; }
  .profile-transfer-warning { flex: none; max-height: 7rem; overflow: auto; overflow-wrap: anywhere; color: var(--gold); }
  .profile-picker .profile-transfer-warning { padding: .5rem 1.25rem; border-bottom: 1px solid var(--line); }
  .profile-footer {
    display: flex; flex: none; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; padding: .75rem 1rem; border-top: 1px solid var(--line);
  }
  .profile-footer button { min-height: 44px; }
  form { display: grid; gap: .55rem; }
  input[type="text"] {
    min-width: 0;
    padding: .6rem .75rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--ink);
    background: #101c1b;
    font: inherit;
  }
  input[type="text"]:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
  .profile-language { border: 0; padding: 0; margin: 0; }
  .profile-language legend { padding: 0; margin-bottom: .4rem; }
  .language-options { display: flex; gap: .5rem; }
  .language-option { position: relative; }
  .language-option input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .language-option span { display: grid; place-items: center; width: 48px; height: 44px; border: 1px solid var(--line); border-radius: 6px; background: #101c1b; }
  .language-option input:checked + span { border-color: var(--gold); box-shadow: inset 0 0 0 1px var(--gold); background: #37473a; }
  .language-option input:focus-visible + span { outline: 2px solid var(--gold); outline-offset: 3px; }
  .language-option input:disabled { cursor: default; }
  .profile-list { list-style: none; margin: 0; padding: 0; }
  .profile-row {
    position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto;
    align-items: center; gap: .375rem; padding: .375rem .75rem;
  }
  .profile-row + .profile-row { border-top: 1px solid var(--line); }
  .profile-row.active { background: #263a30; }
  .profile-row.active::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 3px; background: var(--gold); pointer-events: none; }
  .select-profile {
    display: block; min-width: 0; min-height: 52px; padding: .375rem .5rem; border: 0; border-radius: 7px;
    color: var(--ink); background: transparent; text-align: left;
  }
  .select-profile:hover { background: #40554d62; }
  .profile-details { display: grid; gap: .3rem; }
  .profile-identity { display: flex; flex-wrap: wrap; align-items: baseline; gap: .15rem .5rem; overflow-wrap: anywhere; }
  .profile-identity strong { min-width: 0; font-size: 1rem; }
  .profile-identity small { color: var(--gold); }
  .profile-chips { display: flex; flex-wrap: wrap; gap: .3rem; }
  .profile-chip {
    display: inline-flex; align-items: center; gap: .3rem; padding: .2rem .55rem;
    border: 1px solid var(--line); border-radius: 999px;
    color: var(--muted); background: #101c1b; font-size: .72rem; white-space: nowrap;
  }
  .level-chip { color: var(--mint); border-color: #4a6b60; background: #20372f; }
  .date-chip {
    gap: .35rem; color: #d3e2da; border-color: #435c52; background: #263b34;
    font-variant-numeric: tabular-nums;
  }
  .date-chip :global(svg) { flex: none; color: var(--mint); }
  .chip-description { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .delete-button {
    display: inline-flex; align-items: center; justify-content: center; gap: .5rem;
    min-height: 44px; color: #ffbcba; border-color: #a35257; background: #532b30;
  }
  .delete-button:hover { border-color: #ff9a94; background: #73363f; }
  .profile-row-actions { display: flex; }
  .profile-row-action {
    display: grid; place-items: center; width: 44px; min-height: 44px; padding: 0;
    border-color: transparent; background: transparent;
  }
  .export-profile { color: var(--muted); }
  .export-profile:hover { color: var(--ink); background: #2a3d37; }
  .delete-profile { color: #f39491; }
  .delete-profile:hover { border-color: #8d5353; background: #442c2e; }
  .select-profile:focus-visible, .profile-close:focus-visible, .delete-button:focus-visible, .export-profile:focus-visible {
    outline: 2px solid var(--gold); outline-offset: 2px;
  }
  @media (max-width: 420px) {
    .profile-footer button { flex: 1 1 auto; }
    .profile-row-actions { flex-direction: column; }
  }
  @media (max-width: 360px) {
    .profile-footer button { flex-basis: 100%; }
  }
</style>
