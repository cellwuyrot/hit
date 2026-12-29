export type MailFolder = "inbox" | "sent";

export type MailStatus = {
  address: string;
  incoming: boolean;
  outgoing: boolean;
};

export type MailRow = {
  uid: number;
  from: string;
  to: string;
  subject: string;
  date: string;
  seen: boolean;
};

export type MailPage = {
  rows: MailRow[];
  validity: string;
  more: boolean;
};

export type MailDetails = {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  date: string;
  text: string;
  messageId: string;
  attachments: { name: string; size: number }[];
};
