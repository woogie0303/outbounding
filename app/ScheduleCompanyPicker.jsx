'use client';

import { useId, useMemo, useState } from 'react';
import { Input } from '../components/ui/input';

const normalize = value => (value ?? '').normalize('NFKC').replace(/\s+/gu, '').toLocaleLowerCase('ko');

export default function ScheduleCompanyPicker({ saved, initialId, companyId, onChange }) {
  const id = useId();
  const [query, setQuery] = useState(() => saved[initialId]?.company.name ?? (initialId ? '삭제된 거래처' : ''));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = normalize(query);
  const matches = useMemo(() => {
    if (!term) return Object.values(saved).slice(0, 30).map(({company}) => company);
    const prefix = [], other = [];
    for (const {company} of Object.values(saved)) {
      const name = normalize(company.name);
      if (name.startsWith(term)) prefix.push(company);
      else if (name.includes(term) || normalize(company.city || company.region).includes(term)) other.push(company);
    }
    return [...prefix, ...other].slice(0, 30);
  }, [saved, term]);

  function select(company) {
    onChange(company.id);
    setQuery(company.name);
    setOpen(false);
    setActive(-1);
  }

  return <div className="schedule-company-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label className="sr-only" htmlFor={id}>거래처</label>
    <Input id={id} type="text" role="combobox" autoComplete="off" placeholder="업체명 검색"
      aria-expanded={open} aria-autocomplete="list" aria-controls={open ? id + '-list' : undefined}
      aria-activedescendant={open && matches[active] ? id + '-' + active : undefined}
      value={query} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
      onChange={event => { setQuery(event.target.value); onChange(''); setActive(-1); setOpen(true); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) {
          if (event.key === 'Enter') event.preventDefault();
          event.stopPropagation();
          return;
        }
        switch (event.key) {
          case 'ArrowDown':
          case 'ArrowUp': {
            event.preventDefault();
            setOpen(true);
            if (!matches.length) break;
            const index = event.key === 'ArrowDown' ? (active + 1) % matches.length
              : active <= 0 ? matches.length - 1 : active - 1;
            setActive(index);
            document.getElementById(id + '-' + index)?.scrollIntoView({ block: 'nearest' });
            break;
          }
          case 'Enter':
            if (open) {
              event.preventDefault();
              if (matches[active]) select(matches[active]);
            }
            break;
          case 'Escape':
            if (open) {
              event.stopPropagation();
              setOpen(false);
            }
            break;
        }
      }} />
    <input type="hidden" name="company" value={companyId} />
    {open && <div className="schedule-company-menu">
      <div id={id + '-list'} role="listbox" aria-label="거래처 검색 결과">
        {matches.map((company, index) => <div id={id + '-' + index} key={company.id}
          role="option" aria-selected={active === index}
          onPointerDown={event => event.preventDefault()} onClick={() => select(company)}>
          <span>{company.name}</span>
          {(company.city || company.region) && <small>{company.city || company.region}</small>}
        </div>)}
      </div>
      {!matches.length && <output>일치하는 거래처가 없어요.</output>}
    </div>}
  </div>;
}
