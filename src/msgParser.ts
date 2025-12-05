import CFB from 'cfb';

// MSGファイルのプロパティID
const PROP_IDS = {
  SUBJECT: '0037',
  SENDER_NAME: '0C1A',
  SENDER_EMAIL: '5D02',
  BODY: '1000',
  BODY_HTML: '1013',
  BODY_RTF: '1009',
  HEADERS: '007D',
  RECIPIENT_NAME: '3001',
  RECIPIENT_EMAIL: '39FE',
  ATTACH_FILENAME: '3707',
  ATTACH_FILENAME_SHORT: '3704',
  ATTACH_DATA: '3701',
  ATTACH_EXTENSION: '3703',
};

// プロパティタイプ
const PROP_TYPES = {
  STRING: '001E',
  UNICODE: '001F',
  BINARY: '0102',
};

export interface ParsedEmail {
  subject: string;
  senderName: string;
  senderEmail: string;
  body: string;
  bodyHtml: string;
  headers: string;
  recipients: Array<{ name: string; email: string }>;
  attachments: Array<{
    fileName: string;
    extension: string;
    data: Uint8Array | null;
    entryPath: string;
  }>;
}

export function parseMsg(arrayBuffer: ArrayBuffer): ParsedEmail {
  const cfb = CFB.read(new Uint8Array(arrayBuffer), { type: 'array' });

  const result: ParsedEmail = {
    subject: '',
    senderName: '',
    senderEmail: '',
    body: '',
    bodyHtml: '',
    headers: '',
    recipients: [],
    attachments: [],
  };

  // ルートディレクトリのプロパティを解析
  for (const entry of cfb.FileIndex) {
    const name = entry.name;

    // プロパティストリーム
    if (name.startsWith('__substg1.0_')) {
      const propId = name.substring(12, 16).toUpperCase();
      const propType = name.substring(16, 20).toUpperCase();

      const content = CFB.find(cfb, entry.name);
      if (!content || !content.content) continue;

      // CFBはnumber[]を返すことがあるのでUint8Arrayに変換
      const rawContent = content.content;
      const data = rawContent instanceof Uint8Array ? rawContent : new Uint8Array(rawContent as number[]);
      const value = decodeProperty(data, propType);

      switch (propId) {
        case PROP_IDS.SUBJECT:
          result.subject = value;
          break;
        case PROP_IDS.SENDER_NAME:
          result.senderName = value;
          break;
        case PROP_IDS.SENDER_EMAIL:
          result.senderEmail = value;
          break;
        case PROP_IDS.BODY:
          result.body = value;
          break;
        case PROP_IDS.BODY_HTML:
          if (propType === PROP_TYPES.BINARY) {
            result.bodyHtml = decodeHtmlFromBinary(data);
          } else {
            result.bodyHtml = value;
          }
          break;
        case PROP_IDS.HEADERS:
          result.headers = value;
          break;
      }
    }
  }

  // 添付ファイルを解析 (FullPathsを使用)
  const attachmentPaths = cfb.FullPaths.filter(path =>
    path.includes('__attach_version1.0') && path.endsWith('/')
  );

  for (const attachPath of attachmentPaths) {
    const attachment = {
      fileName: '',
      extension: '',
      data: null as Uint8Array | null,
      entryPath: attachPath,
    };

    // この添付ファイルディレクトリ内のプロパティを検索
    for (let i = 0; i < cfb.FullPaths.length; i++) {
      const fullPath = cfb.FullPaths[i];
      if (!fullPath.startsWith(attachPath) || fullPath === attachPath) continue;

      const entry = cfb.FileIndex[i];
      if (!entry.name.startsWith('__substg1.0_')) continue;

      const propId = entry.name.substring(12, 16).toUpperCase();
      const propType = entry.name.substring(16, 20).toUpperCase();

      const content = CFB.find(cfb, fullPath);
      if (!content || !content.content) continue;

      const rawContent = content.content;
      const data = rawContent instanceof Uint8Array ? rawContent : new Uint8Array(rawContent as number[]);

      switch (propId) {
        case PROP_IDS.ATTACH_FILENAME:
          attachment.fileName = decodeProperty(data, propType);
          break;
        case PROP_IDS.ATTACH_FILENAME_SHORT:
          if (!attachment.fileName) {
            attachment.fileName = decodeProperty(data, propType);
          }
          break;
        case PROP_IDS.ATTACH_EXTENSION:
          attachment.extension = decodeProperty(data, propType);
          break;
        case PROP_IDS.ATTACH_DATA:
          attachment.data = data;
          break;
      }
    }

    if (attachment.fileName || attachment.data) {
      result.attachments.push(attachment);
    }
  }

  // recipientを解析 (FullPathsを使用)
  const recipientPaths = cfb.FullPaths.filter(path =>
    path.includes('__recip_version1.0') && path.endsWith('/')
  );

  for (const recipPath of recipientPaths) {
    const recipient = { name: '', email: '' };

    for (let i = 0; i < cfb.FullPaths.length; i++) {
      const fullPath = cfb.FullPaths[i];
      if (!fullPath.startsWith(recipPath) || fullPath === recipPath) continue;

      const entry = cfb.FileIndex[i];
      if (!entry.name.startsWith('__substg1.0_')) continue;

      const propId = entry.name.substring(12, 16).toUpperCase();
      const propType = entry.name.substring(16, 20).toUpperCase();

      const content = CFB.find(cfb, fullPath);
      if (!content || !content.content) continue;

      const rawContent = content.content;
      const data = rawContent instanceof Uint8Array ? rawContent : new Uint8Array(rawContent as number[]);

      switch (propId) {
        case PROP_IDS.RECIPIENT_NAME:
          recipient.name = decodeProperty(data, propType);
          break;
        case PROP_IDS.RECIPIENT_EMAIL:
          recipient.email = decodeProperty(data, propType);
          break;
      }
    }

    if (recipient.name || recipient.email) {
      result.recipients.push(recipient);
    }
  }

  return result;
}

function decodeProperty(data: Uint8Array, propType: string): string {
  if (propType === PROP_TYPES.UNICODE) {
    // UTF-16LE
    return decodeUtf16LE(data);
  } else if (propType === PROP_TYPES.STRING) {
    // Windows-1252 or ISO-8859-1, try as UTF-8 first
    return decodeString(data);
  }
  return '';
}

function decodeUtf16LE(data: Uint8Array): string {
  const decoder = new TextDecoder('utf-16le');
  let result = decoder.decode(data);
  // null終端を除去
  const nullIndex = result.indexOf('\0');
  if (nullIndex !== -1) {
    result = result.substring(0, nullIndex);
  }
  return result;
}

function decodeString(data: Uint8Array): string {
  // まずUTF-8で試す
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let result = decoder.decode(data);
    const nullIndex = result.indexOf('\0');
    if (nullIndex !== -1) {
      result = result.substring(0, nullIndex);
    }
    return result;
  } catch {
    // Shift_JIS（日本語）で試す
    try {
      const decoder = new TextDecoder('shift_jis');
      let result = decoder.decode(data);
      const nullIndex = result.indexOf('\0');
      if (nullIndex !== -1) {
        result = result.substring(0, nullIndex);
      }
      return result;
    } catch {
      // ISO-8859-1にフォールバック
      const decoder = new TextDecoder('iso-8859-1');
      let result = decoder.decode(data);
      const nullIndex = result.indexOf('\0');
      if (nullIndex !== -1) {
        result = result.substring(0, nullIndex);
      }
      return result;
    }
  }
}

function decodeHtmlFromBinary(data: Uint8Array): string {
  // HTML本文がバイナリとして格納されている場合
  // まずUTF-8、次にShift_JIS、最後にISO-8859-1を試す
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    return decoder.decode(data);
  } catch {
    try {
      const decoder = new TextDecoder('shift_jis');
      return decoder.decode(data);
    } catch {
      const decoder = new TextDecoder('iso-8859-1');
      return decoder.decode(data);
    }
  }
}

export function getAttachmentData(cfb: CFB.CFBFile, attachment: ParsedEmail['attachments'][0]): Uint8Array | null {
  // 添付ファイルのデータを取得
  for (const entry of cfb.FileIndex) {
    if (entry.name.includes(attachment.entryPath) &&
        entry.name.includes('__substg1.0_3701')) {
      const content = CFB.find(cfb, entry.name);
      if (content && content.content) {
        return content.content as Uint8Array;
      }
    }
  }
  return null;
}
