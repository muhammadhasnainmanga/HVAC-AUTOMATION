const toggle = document.querySelector('.admin-menu-toggle');
const sidebar = document.querySelector('.admin-sidebar');
const main = document.querySelector('.admin-main');
const mobile = matchMedia('(max-width: 850px)');
let drawerOpen = false;
function setDrawer(open, returnFocus = true) {
  if (!toggle || !sidebar) return;
  drawerOpen = open && mobile.matches;
  document.body.classList.toggle('admin-drawer-open', drawerOpen);
  toggle.setAttribute('aria-expanded', String(drawerOpen));
  sidebar.inert = mobile.matches && !drawerOpen;
  if (main) main.inert = drawerOpen;
  if (drawerOpen) sidebar.querySelector('a')?.focus();
  else if (returnFocus && mobile.matches) toggle.focus();
}
if (toggle && sidebar) {
  setDrawer(false, false);
  toggle.addEventListener('click', () => setDrawer(!drawerOpen));
  sidebar.querySelector('.admin-drawer-close')?.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', event => {
    if (!drawerOpen) return;
    if (event.key === 'Escape') { event.preventDefault(); setDrawer(false); }
    if (event.key === 'Tab') {
      const focusable = [...sidebar.querySelectorAll('a,button')];
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault(); focusable.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) {
        event.preventDefault(); focusable[0]?.focus();
      }
    }
  });
  document.addEventListener('click', event => {
    if (drawerOpen && !sidebar.contains(event.target) && !toggle.contains(event.target)) setDrawer(false);
  });
  mobile.addEventListener('change', () => setDrawer(false, false));
}
const search = document.querySelector('#project-search');
if (search) {
  const rows = [...document.querySelectorAll('.admin-table-wrap tbody tr')];
  search.addEventListener('input', () => {
    const term = search.value.trim().toLocaleLowerCase();
    rows.forEach(row => { row.hidden = !row.textContent.toLocaleLowerCase().includes(term); });
  });
}
const upload = document.querySelector('.admin-upload');
if (upload) {
  const input = upload.querySelector('input[type=file]');
  const preview = upload.querySelector('.admin-upload-preview');
  const image = preview.querySelector('img');
  const clear = preview.querySelector('[data-clear-image]');
  const original = image.getAttribute('src');
  let objectUrl = null;
  function updatePreview() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = input.files[0] ? URL.createObjectURL(input.files[0]) : null;
    const src = objectUrl || original;
    if (src) image.src = src;
    else image.removeAttribute('src');
    preview.hidden = !src;
    clear.hidden = !objectUrl;
    const file = input.files[0];
    preview.querySelector('[data-image-name]').textContent = file
      ? file.name + ' · ' + Math.max(1, Math.round(file.size / 1024)) + ' KB' : '';
  }
  input.addEventListener('change', updatePreview);
  clear.addEventListener('click', () => { input.value = ''; updatePreview(); input.focus(); });
  const zone = upload.querySelector('.admin-upload-zone');
  for (const eventName of ['dragenter','dragover']) zone.addEventListener(eventName, event => {
    event.preventDefault(); zone.classList.add('is-dragging');
  });
  zone.addEventListener('dragleave', event => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('is-dragging');
  });
  zone.addEventListener('drop', event => {
    event.preventDefault(); zone.classList.remove('is-dragging');
    if (event.dataTransfer.files.length) {
      input.files = event.dataTransfer.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
    }
  });
}
const dialog = document.querySelector('.admin-confirm');
if (dialog) {
  let pending = null;
  let trigger = null;
  let confirmed = false;
  document.querySelectorAll('.admin-delete-form').forEach(form => {
    form.addEventListener('submit', event => {
      if (confirmed) return;
      event.preventDefault();
      pending = form;
      trigger = event.submitter;
      dialog.querySelector('[data-confirm-message]').textContent = 'Delete ' + form.dataset.entryName + '?';
      dialog.showModal();
      dialog.querySelector('[data-cancel]').focus();
    });
  });
  dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-confirm]').addEventListener('click', () => {
    if (!pending || !trigger) return;
    confirmed = true;
    dialog.close();
    pending.requestSubmit(trigger);
    confirmed = false;
  });
  dialog.addEventListener('close', () => { trigger?.focus(); pending = null; });
}
document.querySelectorAll('.admin-body select').forEach((category, selectIndex) => {
  if (category.dataset.customized) return;
  category.dataset.customized = 'true';
  let field = category.parentElement;
  if (!field.classList.contains('admin-select-field')) {
    field = document.createElement('span');
    field.className = 'admin-select-control';
    category.before(field);
    field.append(category);
  }
  const label = category.closest('label') || field.parentElement.querySelector('label');
  const labelText = label?.childNodes[0]?.textContent?.trim() || label?.textContent?.replace(category.value,'').trim() || 'Choose an option';
  const listId = 'admin-select-options-' + selectIndex;
  const trigger = document.createElement('button');
  trigger.type = 'button'; trigger.className = 'admin-select-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-label', labelText);
  trigger.setAttribute('aria-controls', listId);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-haspopup', 'listbox');
  const list = document.createElement('div');
  list.id = listId; list.className = 'admin-select-options';
  list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', labelText);
  list.hidden = true;
  const options = [...category.options].map((option, index) => {
    const el = document.createElement('div');
    el.id = 'project-category-option-' + index;
    el.setAttribute('role', 'option'); el.textContent = option.text;
    el.style.setProperty('--option-index', index);
    el.addEventListener('click', () => { category.selectedIndex = index; category.dispatchEvent(new Event('change',{bubbles:true})); sync(); close(); trigger.focus(); });
    list.append(el);
    return el;
  });
  let highlighted = category.selectedIndex;
  function sync() {
    trigger.textContent = category.options[category.selectedIndex]?.text || '';
    options.forEach((el, i) => el.setAttribute('aria-selected', String(i === category.selectedIndex)));
  }
  function highlight(index) {
    highlighted = (index + options.length) % options.length;
    options.forEach((el, i) => el.classList.toggle('is-highlighted', i === highlighted));
    trigger.setAttribute('aria-activedescendant', options[highlighted].id);
    options[highlighted].scrollIntoView({block:'nearest'});
  }
  function open() {
    list.hidden = false; trigger.setAttribute('aria-expanded','true');
    highlight(category.selectedIndex);
  }
  function close() {
    list.hidden = true; trigger.setAttribute('aria-expanded','false');
    trigger.removeAttribute('aria-activedescendant');
  }
  trigger.addEventListener('click', () => list.hidden ? open() : close());
  label.addEventListener('click', event => { event.preventDefault(); trigger.focus(); });
  trigger.addEventListener('keydown', event => {
    if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();
      if (list.hidden) open();
      else highlight(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : highlighted + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault(); event.stopPropagation(); close();
    } else if ((event.key === 'Enter' || event.key === ' ') && !list.hidden) {
      event.preventDefault(); category.selectedIndex = highlighted; category.dispatchEvent(new Event('change',{bubbles:true})); sync(); close();
    } else if (event.key === 'Tab') close();
  });
  document.addEventListener('click', event => { if (!field.contains(event.target)) close(); });
  category.hidden = true; field.append(trigger, list); sync();
});
const projectHeading = document.querySelector('.admin-list-heading');
const entry = document.querySelector('#entry-form');
if (projectHeading && entry) {
  const modal = document.createElement('dialog');
  modal.className = 'admin-entry-dialog';
  modal.setAttribute('aria-labelledby', 'entry-form-title');
  const title = entry.querySelector('h2');
  title.id = 'entry-form-title';
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'admin-entry-close';
  close.setAttribute('aria-label', 'Close project form'); close.textContent = '×';
  entry.prepend(close);
  entry.before(modal);
  modal.append(entry);
  let opener = null;
  function openForm(source) {
    opener = source;
    modal.showModal();
    entry.querySelector('input:not([type=hidden]):not([type=checkbox])')?.focus();
  }
  close.addEventListener('click', () => modal.close());
  entry.querySelector('.admin-form-cancel')?.addEventListener('click', event => {
    event.preventDefault(); modal.close();
    history.replaceState(null, '', location.pathname);
  });
  projectHeading.querySelector('a').addEventListener('click', event => {
    if (new URL(event.currentTarget.href).pathname === location.pathname) {
      event.preventDefault(); openForm(event.currentTarget);
    }
  });
  modal.addEventListener('close', () => {
    if (location.hash === '#entry-form') history.replaceState(null, '', location.pathname + location.search);
    (opener || projectHeading.querySelector('a'))?.focus();
  });
  if (location.hash === '#entry-form') openForm(null);
}
