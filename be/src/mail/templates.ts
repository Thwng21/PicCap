/** What a code is for: it sets the email's wording. */
export type CodeEmailKind = 'register' | 'password';

const COPY: Record<
  CodeEmailKind,
  { subject: string; title: string; lead: string }
> = {
  register: {
    subject: 'Mã xác nhận tài khoản PicCap',
    title: 'Chào mừng bạn đến với PicCap!',
    lead: 'Nhập mã dưới đây để xác nhận email và hoàn tất tạo tài khoản.',
  },
  password: {
    subject: 'Mã xác nhận đổi mật khẩu PicCap',
    title: 'Xác nhận đổi mật khẩu',
    lead: 'Nhập mã dưới đây trong PicCap để đổi mật khẩu của bạn.',
  },
};

/** Minutes a code stays valid; said in the email. */
export const CODE_TTL_MINUTES = 10;

/**
 * The email with a 6-digit code, as HTML (inline styles and tables, which is what
 * mail apps reliably show) and plain text.
 */
export function codeEmail(code: string, kind: CodeEmailKind) {
  const copy = COPY[kind];
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const text = [
    copy.title,
    '',
    copy.lead,
    '',
    `Mã của bạn: ${spaced}`,
    `Mã có hiệu lực trong ${CODE_TTL_MINUTES} phút.`,
    '',
    'Nếu bạn không yêu cầu mã này, hãy bỏ qua email. Đừng chia sẻ mã cho bất kỳ ai.',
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
<div style="display:none;max-height:0;overflow:hidden;">Mã PicCap của bạn: ${spaced}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0f;padding:32px 16px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#16161d;border-radius:24px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff;">
      <tr><td style="height:6px;background:#ff4d7a;background-image:linear-gradient(90deg,#ff4d7a,#ff9a5c);"></td></tr>
      <tr><td align="center" style="padding:32px 32px 8px;">
        <div style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">Pic<span style="color:#ff9a5c;">Cap</span></div>
      </td></tr>
      <tr><td align="center" style="padding:16px 32px 0;">
        <div style="font-size:20px;font-weight:700;">${copy.title}</div>
        <div style="margin-top:8px;font-size:15px;line-height:22px;color:#a1a1ae;">${copy.lead}</div>
      </td></tr>
      <tr><td align="center" style="padding:28px 32px;">
        <div style="display:inline-block;padding:16px 28px;border-radius:16px;background:#22222c;border:1px solid #33333f;font-size:36px;font-weight:800;letter-spacing:8px;color:#ffffff;">${spaced}</div>
        <div style="margin-top:12px;font-size:13px;color:#a1a1ae;">Mã có hiệu lực trong ${CODE_TTL_MINUTES} phút</div>
      </td></tr>
      <tr><td style="padding:0 32px 32px;">
        <div style="padding:14px 16px;border-radius:12px;background:#1d1d25;font-size:13px;line-height:19px;color:#8a8a96;">
          Nếu bạn không yêu cầu mã này, hãy bỏ qua email. Đừng chia sẻ mã cho bất kỳ ai, kể cả người tự xưng là PicCap.
        </div>
      </td></tr>
    </table>
    <div style="margin-top:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#55555f;">© PicCap · Chia sẻ khoảnh khắc với bạn thân</div>
  </td></tr>
</table>
</body>
</html>`;

  return { subject: copy.subject, html, text };
}
