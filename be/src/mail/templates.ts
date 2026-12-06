/** What an email is for: it sets the wording and where its button goes. */
export type EmailKind = 'register' | 'password';

/** Minutes a link keeps working; said in the email. */
export const LINK_TTL_MINUTES: Record<EmailKind, number> = {
  register: 24 * 60,
  password: 30,
};

const COPY: Record<
  EmailKind,
  { subject: string; title: string; lead: string; button: string }
> = {
  register: {
    subject: 'Xác nhận email để tạo tài khoản PicCap',
    title: 'Chào mừng bạn đến với PicCap!',
    lead: 'Bấm nút dưới đây để xác nhận email và hoàn tất tạo tài khoản.',
    button: 'Xác nhận email',
  },
  password: {
    subject: 'Đổi mật khẩu PicCap',
    title: 'Đổi mật khẩu',
    lead: 'Bấm nút dưới đây để mở trang đặt mật khẩu mới cho tài khoản PicCap của bạn.',
    button: 'Đổi mật khẩu',
  },
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const validFor = (minutes: number) =>
  minutes >= 60 ? `${minutes / 60} giờ` : `${minutes} phút`;

/**
 * The email with a button to the link, as HTML (inline styles and tables, which is
 * what mail apps reliably show) and plain text with the link written out.
 */
export function linkEmail(link: string, kind: EmailKind) {
  const copy = COPY[kind];
  const ttl = validFor(LINK_TTL_MINUTES[kind]);
  const href = escapeHtml(link);
  const font =
    "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const text = [
    copy.title,
    '',
    copy.lead,
    '',
    link,
    '',
    `Liên kết có hiệu lực trong ${ttl} và chỉ dùng được một lần.`,
    'Nếu bạn không yêu cầu email này, hãy bỏ qua nó.',
    '',
    'PicCap',
  ].join('\n');

  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${copy.subject}</title>
</head>
<body style="margin:0;padding:0;background:#0b0b0f;">
<div style="display:none;max-height:0;overflow:hidden;">${copy.lead}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0f;padding:32px 16px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#16161d;border-radius:24px;overflow:hidden;font-family:${font};color:#ffffff;">
      <tr><td style="height:6px;background:#ff4d7a;background-image:linear-gradient(90deg,#ff4d7a,#ff9a5c);"></td></tr>
      <tr><td align="center" style="padding:32px 32px 8px;">
        <div style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">Pic<span style="color:#ff9a5c;">Cap</span></div>
      </td></tr>
      <tr><td align="center" style="padding:16px 32px 0;">
        <div style="font-size:20px;font-weight:700;">${copy.title}</div>
        <div style="margin-top:8px;font-size:15px;line-height:22px;color:#a1a1ae;">${copy.lead}</div>
      </td></tr>
      <tr><td align="center" style="padding:28px 32px 12px;">
        <a href="${href}" target="_blank" style="display:inline-block;padding:14px 32px;border-radius:999px;background:#ff4d7a;background-image:linear-gradient(135deg,#ff4d7a,#ff9a5c);color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">${copy.button}</a>
        <div style="margin-top:12px;font-size:13px;color:#a1a1ae;">Liên kết có hiệu lực trong ${ttl} và chỉ dùng được một lần</div>
      </td></tr>
      <tr><td style="padding:12px 32px 32px;">
        <div style="padding:14px 16px;border-radius:12px;background:#1d1d25;font-size:12px;line-height:18px;color:#8a8a96;word-break:break-all;">
          Nút không bấm được? Mở liên kết này:<br><a href="${href}" style="color:#ff9a5c;">${href}</a><br><br>
          Nếu bạn không yêu cầu email này, hãy bỏ qua nó.
        </div>
      </td></tr>
    </table>
    <div style="margin-top:16px;font-family:${font};font-size:12px;color:#55555f;">© PicCap · Chia sẻ khoảnh khắc với bạn thân</div>
  </td></tr>
</table>
</body>
</html>`;

  return { subject: copy.subject, html, text };
}
