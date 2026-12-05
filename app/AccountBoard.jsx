'use client';

import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {DndContext, MouseSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, useDroppable, closestCenter, pointerWithin, rectIntersection, DragOverlay} from '@dnd-kit/core';
import {SortableContext, useSortable, sortableKeyboardCoordinates, verticalListSortingStrategy, arrayMove} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {defaultRangeExtractor, useVirtualizer} from '@tanstack/react-virtual';
import {Checkbox} from '../components/ui/checkbox';
import {MapPin, Phone} from 'lucide-react';
import {stages} from './stages.mjs';

const layoutKey = 'outbounding.board';
const legacyStages = {'통화 완료':'접촉 중', '후속 연락':'접촉 중', '관심 없음':'종료'};
const stageSet = new Set(stages);
const overscan = 4;

const CardContent = memo(function CardContent({row, note, open, selecting, checked, onSelect}) {
  return <>
    <div className="card-title-row">
      <button type="button" className="board-company" onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      }} onClick={() => open(row)}>{row.name}</button>
      {selecting && <Checkbox aria-label={row.name+' 선택'} checked={checked} onCheckedChange={value => onSelect(row.id, value === true)}/>}
    </div>
    <span className="board-industry">{row.industry}</span>
    <p><MapPin size={13}/>{row.city || row.region}</p>
    <p><Phone size={13}/>{row.phone || '대표전화 미확인'}</p>
    {note && <p className="board-note">{note}</p>}
  </>;
});

function Card({row, note, open, selecting, checked, onSelect, disabled}) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({
    id:row.id, disabled:disabled || selecting,
    transition:{duration:220, easing:'cubic-bezier(0.2, 0, 0, 1)'},
  });
  return <article ref={setNodeRef} className="account-card" {...attributes} {...listeners}
    aria-label={row.name + ' 이동'} data-dragging={isDragging}
    style={{transform:CSS.Transform.toString(transform), transition}}>
    <CardContent row={row} note={note} open={open} selecting={selecting} checked={checked} onSelect={onSelect}/>
  </article>;
}

function Column({stage, rows, activeId, saved, open, selecting, selected, onSelect, disabled}) {
  const {setNodeRef, isOver} = useDroppable({id:stage});
  const scrollRef = useRef(null);
  const indices = useMemo(() => new Map(rows.map((row, index) => [row.id, index])), [rows]);
  const activeIndex = indices.get(activeId);
  const rangeExtractor = useCallback(range => {
    const indices = defaultRangeExtractor(range);
    // Keep the active card mounted while the pointer or keyboard scrolls its column.
    if (activeIndex === undefined || indices.includes(activeIndex)) return indices;
    return [...indices, activeIndex].sort((a,b) => a - b);
  }, [activeIndex]);
  const virtualizer = useVirtualizer({
    count:rows.length,
    getScrollElement:() => scrollRef.current,
    getItemKey:useCallback(index => rows[index].id, [rows]),
    estimateSize:() => 156,
    initialRect:{width:244, height:600},
    gap:10,
    overscan,
    rangeExtractor,
  });
  const items = virtualizer.getVirtualItems();
  const sortableItems = useMemo(() => items.map(item => item.key), [items]);
  const activeOutsideWindow = activeIndex !== undefined && virtualizer.range &&
    (activeIndex < virtualizer.range.startIndex - overscan || activeIndex > virtualizer.range.endIndex + overscan);

  return <section ref={setNodeRef} className="board-column" data-stage-index={stages.indexOf(stage)} data-over={isOver}>
    <h3><span className="stage-dot"/>{stage}<span className="stage-count">{rows.length}</span></h3>
    <div ref={scrollRef} className="board-scroll" tabIndex={rows.length ? 0 : undefined} aria-label={stage + ' 거래처'}>
      <SortableContext items={sortableItems} strategy={activeOutsideWindow ? keepPositions : verticalListSortingStrategy}>
        <div className="board-cards" style={{height:virtualizer.getTotalSize()}}>
          {items.map(({key, index, start}) => {
            const row = rows[index];
            return <div className="board-card-position" key={key} data-index={index} ref={virtualizer.measureElement}
              style={{top:start}}>
              <Card row={row} note={saved[key]?.note} open={open} selecting={selecting} checked={selected.has(key)}
                onSelect={onSelect} disabled={disabled}/>
            </div>;
          })}
        </div>
      </SortableContext>
    </div>
  </section>;
}

const keepPositions = () => null;

function collision(args) {
  if (args.pointerCoordinates) {
    const hits = pointerWithin(args);
    const column = hits.find(hit => stageSet.has(hit.id));
    if (!column) return [];
    const card = hits.find(hit => !stageSet.has(hit.id));
    return [card ?? column];
  }
  const candidates = {...args, droppableContainers:args.droppableContainers.filter(item => item.id !== args.active.id)};
  const intersections = rectIntersection(candidates);
  if (!intersections.length) return closestCenter(candidates);
  return [intersections.find(hit => !stageSet.has(hit.id)) ?? intersections[0]];
}

export function useAccountBoardLayout(onError) {
  const [layout, setLayout] = useState(null);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(layoutKey) || 'null');
      if (stored) {
        setLayout(Object.fromEntries(stages.map(stage => [stage,
          Array.isArray(stored[stage]) ? [...new Set(stored[stage])] : [],
        ])));
      } else {
        const old = JSON.parse(localStorage.getItem('outbounding.stages') || '{}');
        setLayout(Object.fromEntries(stages.map(stage => [stage,
          Object.keys(old).filter(id => (legacyStages[old[id]] || old[id]) === stage),
        ])));
      }
    } catch {
      onError('거래처 정렬을 불러오지 못했습니다.');
      setLayout({});
    }
  }, [onError]);

  const saveLayout = useCallback(next => {
    setLayout(next);
    try {
      localStorage.setItem(layoutKey, JSON.stringify(next));
    } catch {
      onError('정렬을 저장하지 못했습니다.');
    }
  }, [onError]);
  return [layout, saveLayout];
}

export default function AccountBoard({rows, visible, saved, open, onStageChange, disabled, layout, saveLayout, ...selection}) {
  const [activeId, setActiveId] = useState(null);
  const [pending, setPending] = useState(null);
  const saving = useRef(false);
  const sensors = useSensors(useSensor(MouseSensor, {activationConstraint:{distance:6}}),
    useSensor(TouchSensor, {activationConstraint:{delay:180, tolerance:6}}),
    useSensor(KeyboardSensor, {coordinateGetter:sortableKeyboardCoordinates}));

  const displayedLayout = pending?.layout ?? layout;
  const {groups, stageById} = useMemo(() => {
    const groups = Object.fromEntries(stages.map(stage => [stage, []]));
    const fallbackStage = new Map();
    const ranks = Object.fromEntries(stages.map(stage => [stage, new Map()]));
    for (const stage of stages) {
      displayedLayout?.[stage]?.forEach((id, index) => {
        if (!fallbackStage.has(id)) fallbackStage.set(id, stage);
        ranks[stage].set(id, index);
      });
    }
    const stageById = new Map();
    for (const row of rows) {
      const stage = (row.id === pending?.id ? pending.stage : saved[row.id]?.stage)
        ?? fallbackStage.get(row.id) ?? stages[0];
      if (!stageSet.has(stage)) continue;
      stageById.set(row.id, stage);
      groups[stage].push(row);
    }
    for (const stage of stages) {
      const rank = ranks[stage];
      groups[stage].sort((a,b) => (rank.get(a.id) ?? -1) - (rank.get(b.id) ?? -1));
    }
    return {groups, stageById};
  }, [displayedLayout, pending, rows, saved]);

  const visibleGroups = useMemo(() => {
    if (visible === rows) return groups;
    const ids = new Set(visible.map(row => row.id));
    return Object.fromEntries(stages.map(stage => [stage, groups[stage].filter(row => ids.has(row.id))]));
  }, [groups, rows, visible]);

  const activeRow = activeId === null ? null : saved[activeId]?.company;
  async function drop({active, over}) {
    setActiveId(null);
    if (!layout || disabled || saving.current || !over || active.id === over.id) return;
    const source = stageById.get(active.id);
    const overColumn = stageSet.has(over.id);
    const target = overColumn ? over.id : stageById.get(over.id);
    const row = saved[active.id]?.company;
    if (!source || !target || !row) return;

    // Use the full ordered columns so a search or scroll cannot discard hidden positions.
    const next = Object.fromEntries(stages.map(stage => [
      stage, (layout[stage] ?? []).filter(id => id !== active.id),
    ]));
    for (const stage of new Set([source, target])) {
      next[stage] = groups[stage].map(row => row.id);
    }
    if (source === target && !overColumn) {
      const order = next[source];
      next[source] = arrayMove(order, order.indexOf(active.id), order.indexOf(over.id));
    } else {
      next[source] = next[source].filter(id => id !== active.id);
      const index = overColumn ? next[target].length : next[target].indexOf(over.id);
      const below = !overColumn && active.rect.current.translated?.top > over.rect.top + over.rect.height / 2;
      next[target].splice(index + Number(below), 0, active.id);
    }
    for (const stage of new Set([source, target])) {
      next[stage].push(...(layout[stage] ?? []).filter(id => id !== active.id && !saved[id]));
    }

    if (source === target || !onStageChange) {
      saveLayout(next);
      return;
    }

    saving.current = true;
    setPending({id:active.id, stage:target, layout:next});
    try {
      if (await onStageChange(row, target)) saveLayout(next);
    } finally {
      setPending(null);
      saving.current = false;
    }
  }

  return <DndContext sensors={sensors} collisionDetection={collision}
    onDragStart={({active}) => setActiveId(active.id)} onDragCancel={() => setActiveId(null)} onDragEnd={drop}>
    <div className="account-board">{stages.map(stage => <Column key={stage} stage={stage} rows={visibleGroups[stage]}
      activeId={activeId} saved={saved} open={open} disabled={disabled || !layout || !!pending} {...selection}/>)}</div>
    {typeof document !== 'undefined' && createPortal(
      <DragOverlay>{activeRow && <article className="account-card drag-preview">
        <strong>{activeRow.name}</strong><span className="board-industry">{activeRow.industry}</span>
        <p>{activeRow.city || activeRow.region}</p><p>{activeRow.phone || '대표전화 미확인'}</p>
        {saved[activeRow.id]?.note && <p className="board-note">{saved[activeRow.id].note}</p>}
      </article>}</DragOverlay>, document.body)}
  </DndContext>;
}
