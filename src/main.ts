import { parseMsg, type ParsedEmail } from './msgParser';
import './style.css';

// DOM要素
const dropZone = document.getElementById('drop-zone') as HTMLDivElement;
const fileInput = document.getElementById('file-input') as HTMLInputElement;
const fileButton = document.getElementById('file-button') as HTMLButtonElement;
const emailContainer = document.getElementById('email-container') as HTMLDivElement;
const errorContainer = document.getElementById('error-container') as HTMLDivElement;

// メール表示要素
const emailSubject = document.getElementById('email-subject') as HTMLHeadingElement;
const emailFrom = document.getElementById('email-from') as HTMLSpanElement;
const emailTo = document.getElementById('email-to') as HTMLSpanElement;
const emailCcRow = document.getElementById('email-cc-row') as HTMLDivElement;
const emailCc = document.getElementById('email-cc') as HTMLSpanElement;
const emailDate = document.getElementById('email-date') as HTMLSpanElement;
const emailBody = document.getElementById('email-body') as HTMLDivElement;
const attachmentsSection = document.getElementById('attachments-section') as HTMLDivElement;
const attachmentsList = document.getElementById('attachments-list') as HTMLDivElement;

let currentEmail: ParsedEmail | null = null;

// ファイル選択ボタン
fileButton.addEventListener('click', () => {
  fileInput.click();
});

// ファイル選択
fileInput.addEventListener('change', (e) => {
  const target = e.target as HTMLInputElement;
  if (target.files && target.files.length > 0) {
    handleFile(target.files[0]);
  }
});

// ドラッグ&ドロップ
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('border-blue-500', 'bg-blue-50');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('border-blue-500', 'bg-blue-50');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('border-blue-500', 'bg-blue-50');

  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
    handleFile(e.dataTransfer.files[0]);
  }
});

// ファイル処理
async function handleFile(file: File): Promise<void> {
  hideError();

  if (!file.name.toLowerCase().endsWith('.msg')) {
    showError('サポートされていないファイル形式です。.msgファイルを選択してください。');
    return;
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const email = parseMsg(arrayBuffer);
    currentEmail = email;
    displayEmail(email);
  } catch (error) {
    console.error('Parse error:', error);
    showError(`ファイルの読み込みに失敗しました: ${error instanceof Error ? error.message : '不明なエラー'}`);
  }
}

// メール表示
function displayEmail(data: ParsedEmail): void {
  // 件名
  emailSubject.textContent = data.subject || '(件名なし)';

  // 差出人
  const from = data.senderName || data.senderEmail || '(不明)';
  const fromEmail = data.senderEmail ? ` <${data.senderEmail}>` : '';
  emailFrom.textContent = from + (data.senderName && data.senderEmail ? fromEmail : '');

  // 宛先（recipientsから取得、またはヘッダーから解析）
  if (data.recipients.length > 0) {
    const toList = data.recipients.map(r => {
      if (r.name && r.email) {
        return `${r.name} <${r.email}>`;
      }
      return r.name || r.email;
    }).join(', ');
    emailTo.textContent = toList;
  } else {
    const toRecipients = parseRecipientsFromHeaders(data.headers, 'To');
    emailTo.textContent = toRecipients || '(不明)';
  }

  // CC（ヘッダーから解析）
  const ccRecipients = parseRecipientsFromHeaders(data.headers, 'Cc');
  if (ccRecipients) {
    emailCcRow.classList.remove('hidden');
    emailCc.textContent = ccRecipients;
  } else {
    emailCcRow.classList.add('hidden');
  }

  // 日時（ヘッダーから解析）
  const date = parseDateFromHeaders(data.headers);
  emailDate.textContent = date || '(不明)';

  // 本文（HTML優先、なければプレーンテキスト）
  displayBody(data);

  // 添付ファイル
  if (data.attachments && data.attachments.length > 0) {
    attachmentsSection.classList.remove('hidden');
    attachmentsList.innerHTML = '';

    data.attachments.forEach((attachment, index) => {
      const button = createAttachmentButton(attachment, index);
      attachmentsList.appendChild(button);
    });
  } else {
    attachmentsSection.classList.add('hidden');
  }

  emailContainer.classList.remove('hidden');
}

// 本文表示
function displayBody(data: ParsedEmail): void {
  emailBody.innerHTML = '';

  // HTMLが有効なHTMLタグを含んでいるか確認
  const hasValidHtml = data.bodyHtml &&
    data.bodyHtml.length > 10 &&
    /<(html|body|div|p|span|table|br|a|img)\b/i.test(data.bodyHtml);

  if (hasValidHtml) {
    // HTML本文をiframeで安全に表示
    const iframe = document.createElement('iframe');
    iframe.className = 'w-full border-0';
    iframe.sandbox.add('allow-same-origin');
    iframe.style.minHeight = '300px';

    emailBody.appendChild(iframe);

    // iframeにHTMLを書き込み
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (iframeDoc) {
      iframeDoc.open();
      iframeDoc.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              font-size: 14px;
              line-height: 1.6;
              color: #333;
              margin: 0;
              padding: 16px;
            }
            img { max-width: 100%; height: auto; }
            a { color: #2563eb; }
            blockquote {
              border-left: 3px solid #ccc;
              margin: 1em 0;
              padding-left: 1em;
              color: #666;
            }
          </style>
        </head>
        <body>${data.bodyHtml}</body>
        </html>
      `);
      iframeDoc.close();

      // iframeの高さを内容に合わせる
      iframe.onload = () => {
        try {
          const height = iframeDoc.body.scrollHeight;
          iframe.style.height = `${Math.max(height, 200)}px`;
        } catch {
          // クロスオリジンエラーの場合は無視
        }
      };
    }
  } else if (data.body) {
    // プレーンテキスト本文
    emailBody.className = 'prose max-w-none text-gray-700 whitespace-pre-wrap';
    emailBody.textContent = data.body;
  } else {
    emailBody.className = 'prose max-w-none text-gray-500';
    emailBody.textContent = '(本文なし)';
  }
}

// ヘッダーから宛先を解析
function parseRecipientsFromHeaders(headers: string | undefined, field: string): string {
  if (!headers) return '';

  // 複数行にまたがるヘッダーも考慮
  const lines = headers.split(/\r?\n/);
  let result = '';
  let capturing = false;

  for (const line of lines) {
    if (line.toLowerCase().startsWith(field.toLowerCase() + ':')) {
      result = line.substring(field.length + 1).trim();
      capturing = true;
    } else if (capturing) {
      if (line.startsWith(' ') || line.startsWith('\t')) {
        result += ' ' + line.trim();
      } else {
        break;
      }
    }
  }

  return result;
}

// ヘッダーから日付を解析
function parseDateFromHeaders(headers: string | undefined): string {
  if (!headers) return '';

  const match = headers.match(/^Date:\s*(.+)$/mi);
  if (match) {
    try {
      const date = new Date(match[1].trim());
      if (!isNaN(date.getTime())) {
        return date.toLocaleString('ja-JP', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          weekday: 'short'
        });
      }
    } catch {
      // パース失敗
    }
    return match[1].trim();
  }
  return '';
}

// 添付ファイルボタン作成
function createAttachmentButton(attachment: ParsedEmail['attachments'][0], index: number): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-sm';

  // アイコン
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('class', 'w-4 h-4 text-gray-500');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('stroke', 'currentColor');
  icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />';

  const text = document.createElement('span');
  text.textContent = attachment.fileName || `添付ファイル ${index + 1}`;

  button.appendChild(icon);
  button.appendChild(text);

  button.addEventListener('click', () => downloadAttachment(index));

  return button;
}

// 添付ファイルダウンロード
function downloadAttachment(index: number): void {
  if (!currentEmail) return;

  const attachment = currentEmail.attachments[index];
  if (!attachment || !attachment.data) {
    showError('添付ファイルのデータが見つかりません');
    return;
  }

  try {
    const data = attachment.data;
    const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    const blob = new Blob([arrayBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = attachment.fileName || `attachment_${index}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (error) {
    showError(`添付ファイルのダウンロードに失敗しました: ${error instanceof Error ? error.message : '不明なエラー'}`);
  }
}

// エラー表示
function showError(message: string): void {
  errorContainer.textContent = message;
  errorContainer.classList.remove('hidden');
  emailContainer.classList.add('hidden');
}

// エラー非表示
function hideError(): void {
  errorContainer.classList.add('hidden');
}
