'use client';

import { useId, useState } from 'react';
import { Input } from '../components/ui/input';

export const normalizeContactName = value => value.trim().normalize('NFKC').toLocaleLowerCase('ko');

export default function RecordContactPicker({ contacts, error, value, onChange, disabled }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = normalizeContactName(value);
  const matches = (contacts ?? []).filter(contact =>
    normalizeContactName(contact.name).includes(term));
  function choose(contact) {
    onChange(contact.name);
    setOpen(false);
    setActive(-1);
  }

  return <div className="record-contact-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label htmlFor={id}>담당자 <span>(선택)</span></label>
    <Input id={id} role="combobox" aria-expanded={open} aria-autocomplete="list"
      aria-controls={open ? id + '-options' : undefined}
      aria-activedescendant={open && matches[active] ? id + '-' + active : undefined}
      autoComplete="off" placeholder="이름 입력 또는 선택" maxLength={120}
      value={value} disabled={disabled}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
      onChange={event => { onChange(event.target.value); setActive(-1); setOpen(true); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setOpen(true);
          if (!matches.length) return;
          const next = event.key === 'ArrowDown' ? (active + 1) % matches.length
            : active <= 0 ? matches.length - 1 : active - 1;
          setActive(next);
          document.getElementById(id + '-' + next)?.scrollIntoView({ block: 'nearest' });
        } else if (event.key === 'Enter' && open) {
          event.preventDefault();
          if (matches[active]) choose(matches[active]);
          else setOpen(false);
        } else if (event.key === 'Escape' && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          setActive(-1);
        }
      }} />
    {open && <div className="record-contact-options">
      <div id={id + '-options'} role="listbox" aria-label="등록된 담당자">
        {matches.map((contact, index) => <div id={id + '-' + index} key={contact.id} role="option"
          aria-selected={active === index} onPointerDown={event => event.preventDefault()}
          onClick={() => choose(contact)}>
          <span>{contact.name}</span>
          {(contact.job_title || contact.team) && <small>{[contact.job_title, contact.team].filter(Boolean).join(' · ')}</small>}
        </div>)}
      </div>
      {error ? <output>담당자를 불러오지 못했어요.</output>
        : contacts === null ? <output>담당자를 불러오는 중…</output>
        : term && !matches.some(contact => normalizeContactName(contact.name) === term)
          ? <output>기록을 저장하면 새 담당자로 추가돼요.</output>
          : !matches.length && <output>등록된 담당자가 없어요.</output>}
    </div>}
  </div>;
}
