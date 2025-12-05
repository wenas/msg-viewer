declare module 'msgreader' {
  export interface MsgAttachment {
    fileName: string;
    fileNameShort?: string;
    extension?: string;
    dataId: number;
    pidContentId?: string;
  }

  export interface MsgRecipient {
    name: string;
    email?: string;
  }

  export interface MsgFileData {
    subject?: string;
    senderName?: string;
    senderEmail?: string;
    body?: string;
    headers?: string;
    attachments?: MsgAttachment[];
    recipients?: MsgRecipient[];
    error?: string;
  }

  export interface MsgAttachmentContent {
    fileName: string;
    content: Uint8Array;
  }

  export default class MsgReader {
    constructor(arrayBuffer: ArrayBuffer);
    getFileData(): MsgFileData;
    getAttachment(index: number | MsgAttachment): MsgAttachmentContent;
  }
}
