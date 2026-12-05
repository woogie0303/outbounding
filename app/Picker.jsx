'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { ChevronDown, Check } from 'lucide-react';

const normalize = (value) => value.replace(/\s+/gu, '').toLowerCase();

export default function Picker({ fields }) {
  const [active, setActive] = useState(null);
  const [group, setGroup] = useState(null);
  const [term, setTerm] = useState('');
  const triggers = useRef({});
  const returnFocus = useRef(null);
  const searchTerm = normalize(term);
  const field = fields[active];
  const matches = Object.entries(field?.groups ?? {}).map(([name, options]) => [
    name, options.filter(option => normalize(name + option).includes(searchTerm)),
  ]).filter(([, options]) => options.length);

  useEffect(() => {
    if (!active && returnFocus.current) {
      triggers.current[returnFocus.current]?.focus();
      returnFocus.current = null;
    }
  }, [active]);

  function open(label, item) {
    const groups = Object.keys(item.groups);
    setGroup(groups.length === 1 ? groups[0] : null);
    setTerm('');
    setActive(label);
  }

  function close() {
    returnFocus.current = active;
    setActive(null);
  }

  function choose(value) {
    field.change(value);
    close();
  }

  return <div className="option-browser">
    {Object.entries(fields).map(([label, item]) => (
      <div className="option-field" key={label}>
        {active !== label ? <Button variant="ghost" className="option-trigger" type="button"
          ref={node => { triggers.current[label] = node; }} aria-expanded={false}
          aria-label={item.value ? label + ' 선택: ' + item.value : undefined} onClick={() => open(label, item)}>
          <span>{item.value || label + ' 선택'}</span><ChevronDown size={14} />
        </Button> : <>
          <Input autoFocus className="option-search" type="search" aria-label={label + ' 검색'}
            placeholder={label + ' 검색'} value={term} onChange={event => setTerm(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') event.preventDefault();
              if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.stopPropagation();
                close();
              }
            }} />
          <div className="option-list" aria-label={label + ' 옵션'}>
            {!term && <Button variant="ghost" type="button" onClick={() => choose('')}>전체 {label}</Button>}
            {matches.map(([name, options]) => <section key={name}>
              {searchTerm ? <h3>{name}</h3> : <Button type="button" className="group-choice" variant="ghost"
                aria-expanded={group === name} onClick={() => setGroup(group === name ? null : name)}>
                {name}<ChevronDown size={13} />
              </Button>}
              {(searchTerm || group === name) && <div>{options.map(option =>
                <Button variant="ghost" key={option} type="button" aria-pressed={field.value === option}
                  onClick={() => choose(option)}>
                  {option}{field.value === option && <Check size={14} />}
                </Button>)}
              </div>}
            </section>)}
            {!matches.length && <output className="picker-empty">일치하는 {label}이 없어요.</output>}
          </div>
        </>}
      </div>
    ))}
  </div>;
}
