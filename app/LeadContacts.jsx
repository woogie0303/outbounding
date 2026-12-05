'use client';

import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AlertDialog } from 'radix-ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { DetailEditor, DetailLoading } from './DetailEditor';
import { Label } from '../components/ui/label';

const contactFields = [
  ['name', '담당자 이름', 'text'],
  ['phone', '연락처', 'tel'],
  ['job_title', '직급', 'text'],
  ['team', '부서', 'text'],
];
const basicColumns = 'id,name,phone';
const fullColumns = basicColumns + ',job_title,team';

export default function LeadContacts({ db, userId, companyId }) {
  const [contacts, setContacts] = useState(null);
  const [supportsDetails, setSupportsDetails] = useState(true);
  const trigger = useRef(null);
  const addButton = useRef(null);
  const deleteButton = useRef(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [draft, setDraft] = useState(null);
  const [dialogMessage, setDialogMessage] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const table = () => db.from('lead_contacts');

  useEffect(() => {
    let active = true;
    async function load() {
      const rows = [];
      let columns = fullColumns;
      for (let offset = 0; ; offset += 500) {
        const page = (fields) => db.from("lead_contacts").select(fields)
          .eq('user_id', userId).eq('company_id', companyId).order('id').range(offset, offset + 499);
        let { data, error } = await page(columns);
        if (!active) return;
        if (offset === 0 && error?.code === '42703') {
          columns = basicColumns;
          ({ data, error } = await page(columns));
        }
        if (!active) return;
        if (error) {
          setMessage('담당자 목록을 불러오지 못했습니다.');
          return;
        }
        rows.push(...data);
        if (data.length < 500) break;
      }
      setSupportsDetails(columns === fullColumns);
      setContacts(rows);
    }
    void load();
    return () => { active = false; };
  }, [db, userId, companyId]);

  function reset() {
    setConfirmDelete(false);
    setEditing(null);
    setDraft(null);
    setDialogMessage('');
  }

  useEffect(() => {
    if (!draft && trigger.current) {
      (trigger.current.isConnected ? trigger.current : addButton.current)?.focus();
      trigger.current = null;
    }
  }, [draft]);

  const editableFields = supportsDetails ? contactFields : contactFields.slice(0, 2);

  function openEditor(contact) {
    trigger.current = document.activeElement;
    setEditing(contact?.id ?? null);
    setDialogMessage('');
    setDraft(Object.fromEntries(editableFields.map(([key]) => [key, contact?.[key] ?? ''])));
  }

  const hasDetails = draft && (supportsDetails ? Object.values(draft).some(value => value.trim()) : draft.name.trim());

  async function save(event) {
    event.preventDefault();
    if (busy || !hasDetails) return;
    setBusy(true);
    setDialogMessage('');
    try {
      const fields = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()]));
      const change = editing ? table().update(fields).eq('id', editing)
        : table().insert({ ...fields, company_id: companyId });
      const { data, error } = await change.select(supportsDetails ? fullColumns : basicColumns).single();
      if (error) throw error;
      setContacts((rows) => editing ? rows.map((row) => row.id === editing ? data : row) : [...rows, data]);
      reset();
    } catch {
      setDialogMessage('담당자를 저장하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !editing) return;
    setBusy(true);
    setDeleteError('');
    try {
      const { error } = await table().delete().eq('id', editing);
      if (error) throw error;
      setContacts((rows) => rows.filter((row) => row.id !== editing));
      reset();
    } catch {
      setDeleteError('담당자를 삭제하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return <section className={draft ? "detail-editor-page" : "detail-section"}>
    <div hidden={Boolean(draft)}>
    {contacts === null && !message && <DetailLoading label="담당자를 불러오는 중…" />}
    {contacts?.length === 0 && <div className="contact-empty">
      <p>등록된 담당자가 없어요.</p>
      <Button ref={addButton} onClick={() => openEditor()}>담당자 추가</Button>
    </div>}
    {!!contacts?.length && <>
      <div className="contact-list-actions"><Button ref={addButton} onClick={() => openEditor()}>담당자 추가</Button></div>
      <ul className="contact-list">{contacts.map(contact => <li className="setting-row" key={contact.id}>
        <button type="button" className="contact-record" disabled={busy} onClick={() => openEditor(contact)}>
          <strong>{contact.name || contact.phone || '이름이 없는 담당자'}</strong>
          {(contact.team || contact.job_title) && <span>{[contact.team, contact.job_title].filter(Boolean).join(' · ')}</span>}
          {contact.name && contact.phone && <span>{contact.phone}</span>}
        </button>
      </li>)}</ul>
    </>}
    {message && <output>{message}</output>}
    </div>
    {draft && <DetailEditor title={editing ? '담당자 수정' : '담당자 추가'} onBack={reset} busy={busy}>
        <form className="lead-contact-fields contact-editor-form" onSubmit={save}>
          {editableFields.map(([key, label, type]) => <div className="contact-field" key={key}>
            <Label htmlFor={`contact-${key}`}>{label}</Label>
            <Input id={`contact-${key}`} type={type} value={draft[key]} maxLength={120} disabled={busy}
              onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
          </div>)}
          {dialogMessage && <p role="alert">{dialogMessage}</p>}
          <div className="contact-editor-actions">
            <Button type="submit" disabled={busy || !hasDetails}>{busy && !confirmDelete ? '저장 중…' : '저장'}</Button>
            {editing && <Button ref={deleteButton} type="button" variant="outline" size="icon"
              className="contact-delete-icon" aria-label="담당자 삭제" disabled={busy}
              onClick={() => { setDeleteError(''); setConfirmDelete(true); }}>
              <Trash2 size={15} aria-hidden="true" />
            </Button>}
          </div>
        </form>
        <AlertDialog.Root open={confirmDelete} onOpenChange={open => { if (!busy) setConfirmDelete(open); }}>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="contact-delete-overlay" />
            <AlertDialog.Content className="contact-delete-confirm"
              onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
              onCloseAutoFocus={event => { event.preventDefault(); deleteButton.current?.focus(); }}>
              <AlertDialog.Title>담당자를 삭제할까요?</AlertDialog.Title>
              <AlertDialog.Description>삭제한 담당자는 다시 복구할 수 없어요.</AlertDialog.Description>
              {deleteError && <p role="alert">{deleteError}</p>}
              <div className="contact-editor-actions">
                <AlertDialog.Cancel asChild><Button variant="outline" disabled={busy}>취소</Button></AlertDialog.Cancel>
                <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
                  {busy ? '삭제 중…' : '삭제'}
                </Button>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
    </DetailEditor>}
  </section>;
}
