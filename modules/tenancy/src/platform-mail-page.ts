// How the platform's own emails look: the logo on an emerald bar, the shop awning under it, then one message with one
// button. Tables, inline styles and bgcolor, because that is what mail apps draw. Each part reads fine with pictures off:
// the logo's alt text is styled like the logo, and the awning says nothing.
import { ROOT_DOMAIN } from './config'

const GREEN = '#0b7f4f'
const NIGHT = '#06281a'
const SOFT = '#456357'
const LEAF = '#eefaf3'
const FONT = "Figtree,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`)

export type PlatformEmailPage = {
  /** The grey line mail apps show after the subject */
  preview: string
  title: string
  text: string
  /** Someone's own words, shown apart and with their line breaks */
  quote?: string
  button?: { label: string; url: string }
  note?: string
}

/** Every value is plain text; it is escaped here */
export function platformEmailPage({ preview, title, text, quote, button, note }: PlatformEmailPage) {
  const site = `https://${ROOT_DOMAIN?.host ?? 'shopyo.co'}`
  const paragraph = (value: string, style: string) => `<p style="margin:0;${style}">${escapeHtml(value)}</p>`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${LEAF};font-family:${FONT};color:${NIGHT}">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:${LEAF}">${escapeHtml(preview)}${'&#8203;&nbsp;'.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${LEAF}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;text-align:left">
<tr><td bgcolor="${GREEN}" style="padding:26px 32px 20px;background:${GREEN};border-radius:18px 18px 0 0"><a href="${site}" style="color:#ffffff;text-decoration:none"><img src="${site}/site/img/email-logo.png" width="148" height="30" alt="shopyo" style="display:block;border:0;color:#ffffff;font-size:26px;line-height:30px;font-weight:800"></a></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;font-size:0;line-height:0"><img src="${site}/site/img/email-awning.png" width="560" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td bgcolor="#ffffff" style="padding:32px 32px 36px;background:#ffffff;border-radius:0 0 18px 18px">
<h1 style="margin:0 0 12px;font-size:26px;line-height:32px;font-weight:800;color:${NIGHT}">${escapeHtml(title)}</h1>
${paragraph(text, `font-size:16px;line-height:25px;color:${NIGHT}`)}
${
  quote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px"><tr><td bgcolor="${LEAF}" style="padding:18px 20px;background:${LEAF};border-radius:12px;font-size:16px;line-height:25px;color:${NIGHT};word-break:break-word">${escapeHtml(quote).replace(/\r?\n/g, '<br>')}</td></tr></table>`
    : ''
}
${
  button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px"><tr><td bgcolor="${GREEN}" style="background:${GREEN};border-radius:12px"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:15px 26px;font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(button.label)}</a></td></tr></table>`
    : ''
}
${note ? paragraph(note, `margin-top:26px;font-size:14px;line-height:21px;color:${SOFT}`) : ''}
</td></tr>
<tr><td align="center" style="padding:22px 16px 0;font-size:13px;line-height:20px;color:${SOFT}">Online shops for small sellers in Pakistan<br><a href="${site}" style="color:${SOFT}">${site.replace('https://', '')}</a> &nbsp;&middot;&nbsp; <a href="${site}/help" style="color:${SOFT}">Help</a> &nbsp;&middot;&nbsp; <a href="${site}/contact" style="color:${SOFT}">Contact</a></td></tr>
</table></td></tr></table>
</body>
</html>`
}
