let closeCurrent;
document.querySelectorAll('.contactgrid select').forEach(select => {
  const label = select.closest('label');
  const name = Array.from(label?.childNodes || []).filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent.trim()).join(' ').trim() || select.name;
  const wrapper = document.createElement('span');
  wrapper.className = 'select-menu';
  select.before(wrapper);
  wrapper.append(select);
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'select-menu-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-label', name);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-haspopup', 'listbox');
  const list = document.createElement('span');
  list.className = 'select-menu-list';
  list.id = `select-list-${select.name}`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', name);
  list.setAttribute('data-lenis-prevent', '');
  list.hidden = true;
  trigger.setAttribute('aria-controls', list.id);
  wrapper.append(trigger, list);
  let active = select.selectedIndex;
  const options = Array.from(select.options, (option, index) => {
    const item = document.createElement('span');
    item.className = 'select-menu-option';
    item.id = `${list.id}-${index}`;
    item.setAttribute('role', 'option');
    item.textContent = option.textContent;
    item.addEventListener('pointermove', () => setActive(index));
    item.addEventListener('click', event => {event.preventDefault(); choose(index);});
    list.append(item);
    return item;
  });
  function render() {
    trigger.textContent = select.options[select.selectedIndex]?.textContent || '';
    trigger.setAttribute('aria-label', `${name}: ${trigger.textContent}`);
    options.forEach((item, index) => item.setAttribute('aria-selected', String(index === select.selectedIndex)));
  }
  function setActive(index) {
    active = Math.max(0, Math.min(index, options.length - 1));
    options.forEach((item, i) => item.classList.toggle('is-active', i === active));
    trigger.setAttribute('aria-activedescendant', options[active].id);
  }
  function close() {
    list.hidden = true;
    wrapper.classList.remove('is-open', 'opens-up');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    if (closeCurrent === close) closeCurrent = null;
  }
  function open() {
    closeCurrent?.();
    const rect = trigger.getBoundingClientRect();
    wrapper.classList.toggle('opens-up', innerHeight - rect.bottom < Math.min(240, options.length * 42) && rect.top > innerHeight - rect.bottom);
    list.hidden = false;
    wrapper.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    setActive(select.selectedIndex);
    options[active].scrollIntoView({block:'nearest'});
    closeCurrent = close;
  }
  function choose(index) {
    select.selectedIndex = index;
    select.dispatchEvent(new Event('change', {bubbles:true}));
    close();
    trigger.focus();
  }
  trigger.addEventListener('click', () => list.hidden ? open() : close());
  trigger.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !list.hidden) {event.preventDefault(); close(); return;}
    if (event.key === 'Tab') {close(); return;}
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (list.hidden) open(); else choose(active);
      return;
    }
    if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();
      if (list.hidden) open();
      else setActive(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : active + (event.key === 'ArrowDown' ? 1 : -1));
      options[active].scrollIntoView({block:'nearest'});
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const index = Array.from(select.options).findIndex(option => option.textContent.toLowerCase().startsWith(event.key.toLowerCase()));
      if (index >= 0) {event.preventDefault(); if (list.hidden) open(); setActive(index); options[index].scrollIntoView({block:'nearest'});}
    }
  });
  select.addEventListener('change', render);
  select.addEventListener('invalid', event => {event.preventDefault(); trigger.focus();});
  select.form?.addEventListener('reset', () => setTimeout(render, 0));
  document.addEventListener('pointerdown', event => {if (!wrapper.contains(event.target)) close();});
  render();
});
