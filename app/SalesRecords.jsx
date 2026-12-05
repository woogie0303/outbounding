'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '../components/ui/button';
import { DetailEditor, DetailLoading } from './DetailEditor';
import RecordContactPicker, { normalizeContactName } from './RecordContactPicker';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';

const columns = 'id,contact_name,contacted_at,note';
const dateTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul',
});

export default function SalesRecords({ db, user, companyId, entry, onSaved }) {
  const [records, setRecords] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [person, setPerson] = useState('');
  const [contacts, setContacts] = useState(null);
  const [contactsError, setContactsError] = useState(false);
  const [next, setNext] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const addButton = useRef(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!open && restoreFocus.current) {
      addButton.current?.focus();
      restoreFocus.current = false;
    }
  }, [open]);

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      const items = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await db.from('lead_contact_history').select(columns)
          .eq('user_id', user.id).eq('company_id', companyId)
          .order('contacted_at', { ascending: false }).order('id')
          .range(offset, offset + 499).abortSignal(request.signal);
        if (request.signal.aborted) return;
        if (error) {
          setLoadError(true);
          return;
        }
        items.push(...data);
        if (data.length < 500) break;
      }
      setRecords(items);
      setLoadError(false);
    }
    void load();
    return () => request.abort();
  }, [db, user.id, companyId, version]);

  useEffect(() => {
    if (!open) return;
    const request = new AbortController();
    async function loadContacts() {
      const items = [];
      let fields = 'id,name,job_title,team';
      for (let offset = 0; ; offset += 500) {
        const page = () => db.from('lead_contacts').select(fields)
          .eq('user_id', user.id).eq('company_id', companyId)
          .order('name').order('id').range(offset, offset + 499).abortSignal(request.signal);
        let { data, error } = await page();
        if (offset === 0 && error?.code === '42703' && !request.signal.aborted) {
          fields = 'id,name';
          ({ data, error } = await page());
        }
        if (request.signal.aborted) return;
        if (error) {
          setContactsError(true);
          return;
        }
        items.push(...data.filter(contact => contact.name.trim()));
        if (data.length < 500) break;
      }
      setContacts(items);
    }
    void loadContacts();
    return () => request.abort();
  }, [open, db, user.id, companyId]);

  function toggleEditor(isOpen) {
    if (savingRef.current) return;
    if (isOpen) {
      restoreFocus.current = true;
      setNote('');
      setPerson('');
      setContacts(null);
      setContactsError(false);
      setNext(entry.next ?? '');
      setSaveError('');
    }
    setOpen(isOpen);
  }

  async function save(event) {
    event.preventDefault();
    const body = note.trim();
    if (savingRef.current || !body || (person.trim() && contacts === null && !contactsError)) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const name = person.trim();
      const match = contacts?.find(contact => normalizeContactName(contact.name) === normalizeContactName(name));
      const { error } = await db.rpc('record_contact_and_person', {
        p_company: companyId, p_name: match?.name ?? name, p_note: body,
        p_update_next: next !== (entry.next ?? ''), p_next: next || null,
      });
      if (error) throw error;
      onSaved(user, companyId, next || null);
      setVersion(value => value + 1);
      setOpen(false);
    } catch {
      setSaveError('연락 기록을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const hasEntries = Boolean(records?.length || entry.note);
  if (open) return <DetailEditor title="연락 기록하기" onBack={() => toggleEditor(false)} busy={saving}>
    <form className="sales-record-form" onSubmit={save}>
      <label className="sales-record-note">기록 내용
        <Textarea required maxLength={2000} value={note} placeholder="통화 내용이나 다음에 확인할 사항을 남겨보세요."
          onChange={event => setNote(event.target.value)} disabled={saving} />
      </label>
      <div className="sales-record-options">
        <RecordContactPicker contacts={contacts} error={contactsError} value={person}
          onChange={setPerson} disabled={saving} />
        <label>다음 연락일 <span>(선택)</span><Input type="date" value={next}
          onChange={event => setNext(event.target.value)} disabled={saving} /></label>
      </div>
      {saveError && <p role="alert">{saveError}</p>}
      <div className="contact-editor-actions">
        <Button type="submit" disabled={saving || !note.trim() || Boolean(person.trim() && contacts === null && !contactsError)}>{saving ? '저장 중…' : '저장'}</Button>
      </div>
    </form>
  </DetailEditor>;

  return <section className="detail-section">
    {!records && !loadError ? <DetailLoading label="연락 기록을 불러오는 중…" /> : <>
    <div className={hasEntries ? 'contact-list-actions' : 'contact-empty'}>
      {!hasEntries && records && <p>등록된 연락 기록이 없어요.</p>}
      <Button ref={addButton} onClick={() => toggleEditor(true)}>연락 기록하기</Button>
    </div>
    {loadError && <div role="status">연락 기록을 불러오지 못했어요. <Button variant="ghost" onClick={() => setVersion(value => value + 1)}>다시 시도</Button></div>}
    {hasEntries && <ol className="sales-records">
      {records?.map(record => <li key={record.id}>
        <span className="sales-record-icon" aria-hidden="true"><MessageSquare size={15} /></span>
        <div className="sales-record-body">
          <div className="sales-record-meta">
            {record.contact_name && <strong>{record.contact_name}</strong>}
            <time dateTime={record.contacted_at}>{dateTime.format(new Date(record.contacted_at))}</time>
          </div>
          <p>{record.note}</p>
        </div>
      </li>)}
      {entry.note && <li>
        <span className="sales-record-icon" aria-hidden="true"><MessageSquare size={15} /></span>
        <div className="sales-record-body"><div className="sales-record-meta"><strong>기존 메모</strong></div><p>{entry.note}</p></div>
      </li>}
    </ol>}
    </>}
  </section>;
}
