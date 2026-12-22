// Presents downloadable workbooks and hosted spreadsheet attachments.
import type { Attachment } from '@/lib/content-schema';
import { getWorkbook } from '@/lib/admin/workbooks';
import { WorkbookTitleBar, WorkbookViewer } from './WorkbookViewer';
import { WorkbookPanel } from './WorkbookPanel';
import { SheetEmbed } from './SheetEmbed';
import { sheetEmbed } from '@/lib/sheet-embed';
import { visitorAssetUrl } from '@/lib/cloud/assets';
import { getCloudWorkbook } from '@/lib/cloud/workbooks';
import { runtimeSetting } from '@/lib/runtime-env';

/** Where the uploaded workbook downloads from: Storage in the Worker, the admin route, or the export. */
function workbookDownloadHref(id: string) {
  if (runtimeSetting('PORTFOLIO_DATA_SOURCE') === 'cloudflare')
    return visitorAssetUrl(`/downloads/workbooks/${id}.xlsx`);
  if (runtimeSetting('PORTFOLIO_ADMIN') === '1') return `/media/workbooks/${id}/`;
  return `/downloads/workbooks/${id}.xlsx`;
}

export async function ResearchAttachments({ attachments }: { attachments: Attachment[] }) {
  if (!attachments.length) return null;
  const cloud = runtimeSetting('PORTFOLIO_DATA_SOURCE') === 'cloudflare';
  const previews = new Map(
    cloud
      ? await Promise.all(
          attachments
            .filter((item) => item.kind === 'excel')
            .map(async (item) => [item.id, await getCloudWorkbook(item.id)] as const),
        )
      : [],
  );
  return (
    <section className="research-attachments" aria-labelledby="sheets-heading" id="sheets">
      <h2 id="sheets-heading">Sheets &amp; models</h2>
      {attachments.map((attachment) => {
        const embed = sheetEmbed(attachment);
        if (embed)
          return (
            <div className="sheet-embed-attachment" key={attachment.id}>
              <SheetEmbed label={attachment.label} {...embed} />
              {attachment.kind === 'excel' && (
                <div className="workbook-actions">
                  <a className="button-primary" href={workbookDownloadHref(attachment.id)} download>
                    Download workbook
                  </a>
                </div>
              )}
            </div>
          );
        // Access depends on the owner's sharing settings, so the row does not promise "view only".
        // The new-tab hint is the link's description, which keeps its name "Open sheet".
        if (attachment.kind === 'google')
          return (
            <div className="sheet-link-card" key={attachment.id}>
              <div>
                <p className="sheet-link-title">{attachment.label}</p>
                <p id={`sheet-hint-${attachment.id}`}>Google Sheets, opens in a new tab</p>
              </div>
              <a
                href={attachment.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-describedby={`sheet-hint-${attachment.id}`}
              >
                Open sheet
              </a>
            </div>
          );
        if (attachment.kind === 'microsoft') return null;
        const workbook = cloud ? previews.get(attachment.id) : getWorkbook(attachment.id);
        if (!workbook)
          return (
            <div className="workbook" key={attachment.id}>
              <p className="workbook-kind">Excel workbook</p>
              <div className="workbook-window">
                <WorkbookTitleBar name={attachment.label} />
                <p className="workbook-unavailable">This workbook is temporarily unavailable.</p>
              </div>
            </div>
          );
        const count = workbook.preview.sheets.length;
        return (
          <WorkbookPanel key={attachment.id} downloadHref={workbookDownloadHref(attachment.id)}>
            <p className="workbook-kind">
              Excel workbook with {count} {count === 1 ? 'sheet' : 'sheets'}
            </p>
            <WorkbookViewer
              preview={workbook.preview}
              label={attachment.label}
              filename={workbook.filename}
            />
          </WorkbookPanel>
        );
      })}
    </section>
  );
}
