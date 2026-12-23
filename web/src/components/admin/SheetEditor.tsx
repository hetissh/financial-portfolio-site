// Attaches validated local and hosted spreadsheet viewers to a note.
'use client';
import { useState } from 'react';
import { attachmentSchema, googleSheetUrl, type Attachment } from '@/lib/content-schema';
import { parseEmbedInput, sheetEmbed } from '@/lib/sheet-embed';
import {
  responseMessage,
  workbookPreviewSchema,
  workbookUploadSchema,
} from '@/lib/admin/client-response';
import type { WorkbookPreview } from '@/lib/workbook-preview';
import { parseWorkbookInProcess } from '@/lib/workbook-parser.mjs';
import { WorkbookViewer } from '@/components/WorkbookViewer';
import { SheetEmbed } from '@/components/SheetEmbed';
import { Field } from './fields';
import styles from './admin.module.css';
type Preview =
  | { kind: 'local'; label: string; data: WorkbookPreview }
  | { kind: 'embed'; attachment: Attachment };
const noIssues = new Map<string, string[]>();

/** The row's one-line description. Size and sheet count are not stored, so they are not shown. */
function describeAttachment(attachment: Attachment) {
  if (attachment.kind === 'google')
    return attachment.embedUrl
      ? 'Published Google Sheet, shown in the note'
      : 'Google Sheets, opens in a new tab';
  if (attachment.kind === 'microsoft') return 'Hosted Excel workbook';
  return attachment.embedUrl
    ? 'Uploaded Excel workbook with a hosted viewer. Visitors can download it.'
    : 'Uploaded Excel workbook. Visitors can download it.';
}

export function SheetEditor({
  attachments,
  onChange,
  onBusy,
  issues = noIssues,
}: {
  attachments: Attachment[];
  onChange: (attachments: Attachment[]) => void;
  onBusy: (busy: boolean) => void;
  issues?: Map<string, string[]>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [googleEmbed, setGoogleEmbed] = useState('');
  const [excelLabel, setExcelLabel] = useState('');
  const [excelEmbed, setExcelEmbed] = useState('');
  const [excelOriginal, setExcelOriginal] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  // Attachment fields fold away behind 'Edit details'; a new attachment opens its own.
  const [openDetails, setOpenDetails] = useState(() => new Set<string>());
  // One connect form at a time, opened from its button in the add row.
  const [connectForm, setConnectForm] = useState<'google' | 'microsoft' | null>(null);
  const failure = (cause: unknown) =>
    setError(cause instanceof Error ? cause.message : 'Could not read this sheet. Try again.');
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.set('file', file);
      if (process.env.NEXT_PUBLIC_PORTFOLIO_DATA_SOURCE === 'cloudflare') {
        const previewData = parseWorkbookInProcess(new Uint8Array(await file.arrayBuffer()));
        body.set('preview', JSON.stringify(previewData));
      }
      const result = await fetch('/admin/api/workbooks/', {
        method: 'POST',
        headers: { 'X-Portfolio-Admin': '1' },
        body,
      });
      const responseBody: unknown = await result.json();
      if (!result.ok)
        throw new Error(responseMessage(responseBody, 'Could not upload this workbook.'));
      const value = workbookUploadSchema.safeParse(responseBody);
      if (!value.success)
        throw new Error('The admin returned an invalid workbook response. Try again.');
      onChange([...attachments, value.data.attachment]);
      setOpenDetails((current) => new Set(current).add(value.data.attachment.id));
      setPreview({ kind: 'local', label: value.data.attachment.label, data: value.data.preview });
    } catch (cause) {
      failure(cause);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  function googleAttachment() {
    if (!label.trim()) throw new Error('Enter a Google Sheet name.');
    const embedUrl = googleEmbed.trim() ? parseEmbedInput(googleEmbed, 'google') : undefined;
    const original = url.trim() || embedUrl || '';
    if (!googleSheetUrl.safeParse(original).success)
      throw new Error('Enter a sheet name and a valid Google Sheets sharing link.');
    return attachmentSchema.parse({
      kind: 'google',
      id: crypto.randomUUID(),
      label,
      url: original,
      embedUrl,
    });
  }
  function excelAttachment() {
    if (!excelLabel.trim()) throw new Error('Enter an Excel workbook name.');
    const embedUrl = parseEmbedInput(excelEmbed, 'microsoft');
    const parsed = attachmentSchema.safeParse({
      kind: 'microsoft',
      id: crypto.randomUUID(),
      label: excelLabel,
      embedUrl,
      originalUrl: excelOriginal.trim() || undefined,
    });
    if (!parsed.success) throw new Error(parsed.error.issues[0].message);
    return parsed.data;
  }
  function showEmbed(attachment: Attachment) {
    if (!sheetEmbed(attachment))
      throw new Error(
        attachment.kind === 'google'
          ? 'Add a published Google Sheets embed link to preview the sheet here.'
          : 'Add a generated Excel embed link to preview the workbook here.',
      );
    setPreview({ kind: 'embed', attachment });
  }
  // Preview can validate a provider link without mutating the note's attachments.
  function connect(provider: 'google' | 'microsoft', previewOnly = false) {
    setError('');
    try {
      const attachment = provider === 'google' ? googleAttachment() : excelAttachment();
      if (previewOnly) {
        showEmbed(attachment);
        return;
      }
      onChange([...attachments, attachment]);
      setOpenDetails((current) => new Set(current).add(attachment.id));
      setConnectForm(null);
      if (sheetEmbed(attachment)) setPreview({ kind: 'embed', attachment });
      if (provider === 'google') {
        setLabel('');
        setUrl('');
        setGoogleEmbed('');
      } else {
        setExcelLabel('');
        setExcelEmbed('');
        setExcelOriginal('');
      }
    } catch (cause) {
      failure(cause);
    }
  }
  function change(id: string, field: 'label' | 'url' | 'embedUrl' | 'originalUrl', value: string) {
    onChange(
      attachments.map((attachment) => {
        if (attachment.id !== id) return attachment;
        let next = value;
        if (field === 'embedUrl' && value.trim().startsWith('<')) {
          try {
            next = parseEmbedInput(value, attachment.kind === 'google' ? 'google' : 'microsoft');
          } catch {
            /* Keep an incomplete paste for validation and correction. */
          }
        }
        return {
          ...attachment,
          [field]:
            (field === 'embedUrl' || field === 'originalUrl') && !next.trim() ? undefined : next,
        };
      }),
    );
  }
  async function showPreview(attachment: Attachment) {
    setError('');
    if (attachment.embedUrl || attachment.kind !== 'excel') {
      try {
        const parsed = attachmentSchema.safeParse(attachment);
        if (!parsed.success) throw new Error(parsed.error.issues[0].message);
        showEmbed(parsed.data);
      } catch (cause) {
        failure(cause);
      }
      return;
    }
    setBusy(true);
    onBusy(true);
    try {
      const result = await fetch(`/admin/api/workbooks/${attachment.id}/?preview=1`);
      if (!result.ok) throw new Error('Unable to read this workbook. Try uploading it again.');
      const preview = workbookPreviewSchema.safeParse(await result.json());
      if (!preview.success) throw new Error('The admin returned an invalid workbook preview.');
      setPreview({ kind: 'local', label: attachment.label, data: preview.data });
    } catch (cause) {
      failure(cause);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  const embedPreview = preview?.kind === 'embed' ? sheetEmbed(preview.attachment) : undefined;
  const hasIssues = (index: number) =>
    [...issues.keys()].some((key) => key.startsWith(`attachments.${index}.`));
  function toggleDetails(id: string) {
    setOpenDetails((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  return (
    <fieldset className={styles.fieldset} disabled={busy} id="editor-sheets">
      <legend className={styles.legend}>Sheets &amp; models</legend>
      <p className={styles.intro}>Up to 12 per note. Save the note after changing attachments.</p>
      {error && (
        <p role="alert" className={styles.reAlert}>
          {error}
        </p>
      )}
      {issues.get('attachments') && (
        <p className={styles.error} id="field-attachments">
          {issues.get('attachments')!.join(' ')}
        </p>
      )}
      {attachments.length > 0 && (
        <ul className={styles.reSheetList} aria-label="Attached sheets">
          {attachments.map((attachment, index) => {
            // Fields with validation issues stay visible so the error summary can reach them.
            const detailsOpen = openDetails.has(attachment.id) || hasIssues(index);
            const detailsId = `sheet-details-${attachment.id}`;
            return (
              <li className={styles.reSheetRow} key={attachment.id}>
                <div className={styles.reSheetSummary}>
                  <div className={styles.reSheetName}>
                    <strong>{attachment.label || `Sheet ${index + 1}`}</strong>
                    <span>{describeAttachment(attachment)}</span>
                  </div>
                  <div className={styles.reSheetActions}>
                    <button
                      className={styles.reTextAction}
                      type="button"
                      onClick={() => void showPreview(attachment)}
                    >
                      Preview
                      <span className={styles.srOnly}>
                        {attachment.kind === 'excel' && !attachment.embedUrl
                          ? ' workbook'
                          : ' embed'}
                      </span>
                    </button>
                    <button
                      className={styles.reTextAction}
                      type="button"
                      aria-expanded={detailsOpen}
                      aria-controls={detailsId}
                      onClick={() => {
                        if (!(detailsOpen && hasIssues(index))) toggleDetails(attachment.id);
                      }}
                    >
                      Edit details
                      <span className={styles.srOnly}> for sheet {index + 1}</span>
                    </button>
                    <button
                      className={`${styles.reTextAction} ${styles.reDanger}`}
                      type="button"
                      onClick={() => {
                        onChange(attachments.filter((item) => item.id !== attachment.id));
                        setPreview(null);
                      }}
                    >
                      Remove
                      <span className={styles.srOnly}> attachment {attachment.label}</span>
                    </button>
                  </div>
                </div>
                <div id={detailsId} className={styles.reSheetDetails} hidden={!detailsOpen}>
                  <Field
                    field={`attachments.${index}.label`}
                    label={`Sheet ${index + 1} name`}
                    issues={issues}
                  >
                    {(props) => (
                      <input
                        {...props}
                        className={styles.input}
                        value={attachment.label}
                        maxLength={120}
                        onChange={(event) => change(attachment.id, 'label', event.target.value)}
                      />
                    )}
                  </Field>
                  {attachment.kind === 'google' && (
                    <Field
                      field={`attachments.${index}.url`}
                      label={`Sheet ${index + 1} link`}
                      issues={issues}
                    >
                      {(props) => (
                        <input
                          {...props}
                          className={styles.input}
                          type="url"
                          value={attachment.url}
                          onChange={(event) => change(attachment.id, 'url', event.target.value)}
                        />
                      )}
                    </Field>
                  )}
                  <Field
                    field={`attachments.${index}.embedUrl`}
                    label={`Sheet ${index + 1} embed URL or code`}
                    optional={attachment.kind !== 'microsoft'}
                    hint={
                      attachment.kind === 'google'
                        ? 'Use Publish to web → Embed in Google Sheets. Without an embed link, this stays an Open sheet link.'
                        : 'Paste the generated embed link or iframe from OneDrive or SharePoint. Uploaded files keep their local preview when this is blank.'
                    }
                    issues={issues}
                  >
                    {(props) => (
                      <textarea
                        {...props}
                        className={styles.input}
                        rows={2}
                        maxLength={8192}
                        value={attachment.embedUrl ?? ''}
                        onChange={(event) => change(attachment.id, 'embedUrl', event.target.value)}
                      />
                    )}
                  </Field>
                  {attachment.kind !== 'google' && (
                    <Field
                      field={`attachments.${index}.originalUrl`}
                      label={`Sheet ${index + 1} original workbook link`}
                      optional
                      hint="Used by Open original. Defaults to the embed link."
                      issues={issues}
                    >
                      {(props) => (
                        <input
                          {...props}
                          className={styles.input}
                          type="url"
                          value={attachment.originalUrl ?? ''}
                          onChange={(event) =>
                            change(attachment.id, 'originalUrl', event.target.value)
                          }
                        />
                      )}
                    </Field>
                  )}
                  {attachment.kind === 'google' &&
                    googleSheetUrl.safeParse(attachment.url).success && (
                      <a
                        className={styles.reTextAction}
                        href={attachment.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open Google Sheet ↗
                      </a>
                    )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {preview && (
        <div className={styles.reSheetPreview}>
          <div className={styles.reSheetPreviewHead}>
            <span>
              Preview: {preview.kind === 'local' ? preview.label : preview.attachment.label}
            </span>
            <button className={styles.reTextAction} type="button" onClick={() => setPreview(null)}>
              Close preview
            </button>
          </div>
          {preview.kind === 'local' ? (
            <WorkbookViewer preview={preview.data} label={preview.label} />
          ) : (
            embedPreview && <SheetEmbed label={preview.attachment.label} {...embedPreview} />
          )}
        </div>
      )}
      {attachments.length < 12 && (
        <>
          <div className={styles.actions}>
            {/* A label styled as the button opens the visually hidden file picker. */}
            <label className={`${styles.secondary} ${styles.reFileButton}`}>
              Upload a workbook
              <input
                className={styles.srOnly}
                type="file"
                aria-describedby="sheet-upload-hint"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(event) => {
                  void upload(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              className={styles.secondary}
              aria-expanded={connectForm === 'google'}
              aria-controls="sheet-connect-form"
              onClick={() => setConnectForm(connectForm === 'google' ? null : 'google')}
            >
              Connect a Google Sheet
            </button>
            <button
              type="button"
              className={styles.secondary}
              aria-expanded={connectForm === 'microsoft'}
              aria-controls="sheet-connect-form"
              onClick={() => setConnectForm(connectForm === 'microsoft' ? null : 'microsoft')}
            >
              Embed an Excel workbook
            </button>
          </div>
          <p className={styles.hint} id="sheet-upload-hint">
            .xlsx · up to 5 MB · no macros or external workbook links. Publishing includes the
            original file, including hidden content.
          </p>
          {/* Mounted only while busy: the editor's save line is the page's one lasting status. */}
          {busy && (
            <p className={styles.hint} role="status">
              Reading workbook…
            </p>
          )}
          <div id="sheet-connect-form" hidden={!connectForm}>
            {connectForm === 'google' && (
              <div className={styles.reConnectForm} role="group" aria-labelledby="google-heading">
                <h3 id="google-heading">Connect a Google Sheet</h3>
                <label className={styles.field}>
                  <span className={styles.label}>Google Sheet name</span>
                  <input
                    className={styles.input}
                    value={label}
                    maxLength={120}
                    onChange={(event) => setLabel(event.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.label}>Google Sheets sharing link</span>
                  <input
                    className={styles.input}
                    type="url"
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/…"
                  />
                </label>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="new-google-embed">
                    Google Sheets embed URL or code
                  </label>
                  <textarea
                    id="new-google-embed"
                    className={styles.input}
                    rows={2}
                    maxLength={8192}
                    value={googleEmbed}
                    onChange={(event) => setGoogleEmbed(event.target.value)}
                    placeholder="Paste the published /pubhtml link or iframe code"
                  />
                </div>
                <p className={styles.hint}>
                  In Google Sheets, choose File → Share → Publish to web → Embed. You can publish
                  selected sheets; the published view is read-only and does not show formulas. Only
                  embed content intended for your visitors. A sharing link alone remains an Open
                  sheet link.
                </p>
                <div className={styles.actions}>
                  <button
                    className="button-primary"
                    type="button"
                    onClick={() => connect('google')}
                  >
                    Attach Google Sheet
                  </button>
                  <button
                    className={styles.reTextAction}
                    type="button"
                    onClick={() => connect('google', true)}
                  >
                    Preview Google embed
                  </button>
                </div>
              </div>
            )}
            {connectForm === 'microsoft' && (
              <div className={styles.reConnectForm} role="group" aria-labelledby="excel-heading">
                <h3 id="excel-heading">Embed an Excel workbook</h3>
                <label className={styles.field}>
                  <span className={styles.label}>Excel workbook name</span>
                  <input
                    className={styles.input}
                    value={excelLabel}
                    maxLength={120}
                    onChange={(event) => setExcelLabel(event.target.value)}
                  />
                </label>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="new-excel-embed">
                    Excel embed URL or code
                  </label>
                  <textarea
                    id="new-excel-embed"
                    className={styles.input}
                    rows={2}
                    maxLength={8192}
                    value={excelEmbed}
                    onChange={(event) => setExcelEmbed(event.target.value)}
                    placeholder="Paste the embed link or iframe from OneDrive or SharePoint"
                  />
                </div>
                <label className={styles.field}>
                  <span className={styles.label}>Original Excel workbook link (optional)</span>
                  <input
                    className={styles.input}
                    type="url"
                    value={excelOriginal}
                    onChange={(event) => setExcelOriginal(event.target.value)}
                    placeholder="https://onedrive.live.com/…"
                  />
                </label>
                <p className={styles.hint}>
                  Host the workbook on OneDrive or SharePoint, then use its Embed option. Visitors
                  need permission to view it. This adds a hosted viewer; it does not upload your
                  file to Microsoft.
                </p>
                <div className={styles.actions}>
                  <button
                    className="button-primary"
                    type="button"
                    onClick={() => connect('microsoft')}
                  >
                    Attach Excel embed
                  </button>
                  <button
                    className={styles.reTextAction}
                    type="button"
                    onClick={() => connect('microsoft', true)}
                  >
                    Preview Excel embed
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </fieldset>
  );
}
