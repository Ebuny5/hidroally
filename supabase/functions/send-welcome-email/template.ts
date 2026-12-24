// The welcome email. Social icons are hosted image files (pointers in src/assets/email)
// because mail apps do not draw inline SVG.
const SITE = 'https://www.hidroally.com';
const LOGO = `${SITE}/sweatsmart-logo.png`;

const SOCIALS = [
  { name: 'Facebook', href: 'https://www.facebook.com/giftovatetherapeutics', icon: 'https://www.hidroally.com/__l5e/assets-v1/24a358b7-0345-434d-b176-dadb98af6a55/email-facebook.png' },
  { name: 'Instagram', href: 'https://www.instagram.com/giftovatetherapeutics', icon: 'https://www.hidroally.com/__l5e/assets-v1/397cd3d2-391b-4342-9df4-d2e50aab1cc2/email-instagram.png' },
  { name: 'LinkedIn', href: 'https://www.linkedin.com/company/giftovate-therapeutics-ltd/', icon: 'https://www.hidroally.com/__l5e/assets-v1/11e5cca5-f5ec-455b-8748-0ac5110c37b6/email-linkedin.png' },
  { name: 'X', href: 'https://x.com/giftovatethera', icon: 'https://www.hidroally.com/__l5e/assets-v1/87988967-8a95-4748-b48e-a94cae8736ba/email-x.png' },
];

const FOOTER_LINKS = [
  { label: 'About', href: `${SITE}/about` },
  { label: 'Contact', href: `${SITE}/contact` },
  { label: 'Terms', href: `${SITE}/terms` },
  { label: 'Privacy', href: `${SITE}/privacy` },
];

const FEATURES: [string, string][] = [
  ['Precision Logging', 'Track flare-ups, triggers, and HDSS severity scores with daily tracking and dry day records.'],
  ['HidroAlly Companion', 'Access 24/7 confidential clinical insights, photo discussions, and context-matched relief strategies.'],
  ['Analytics', 'Discover your peak sweating hours, interactive trigger web, most affected anatomical areas, and dry day consistency score.'],
  ['Clinical Care Guide', 'Explore evidence-based treatment options and daily clinical routines tailored specifically to your affected body areas.'],
  ['Climate &amp; Solar Alerts', 'Calibrate personal Heat Index and UV thresholds to receive timely alerts before tough weather days.'],
  ['Specialist Radar', 'Locate certified dermatologists near you and share your Clinical Referral Report to start your care path.'],
  ['Wearable Sensor Simulator', 'Test simulated Electrodermal Activity (EDA) and heart rate responses to understand autonomic patterns.'],
];

/** The designed footer every HidroAlly email ends with. */
export function emailFooterHtml(unsubscribeUrl: string, year: number): string {
  const socials = SOCIALS.map((s) =>
    `<td style="padding: 0 7px;"><a href="${s.href}" target="_blank" style="text-decoration: none;"><img src="${s.icon}" width="36" height="36" alt="${s.name}" style="display: block; border: 0; border-radius: 18px;"></a></td>`).join('');
  const links = FOOTER_LINKS.map((l) =>
    `<a href="${l.href}" target="_blank" style="color: #F0ABFC; text-decoration: none; font-weight: 600;">${l.label}</a>`).join('<span style="color: #7C5CB8;">&nbsp;&nbsp;&middot;&nbsp;&nbsp;</span>');
  return `<tr>
            <td align="center" bgcolor="#1B0B3A" style="background-color: #1B0B3A; background-image: linear-gradient(160deg, #1B0B3A, #3B1375); padding: 36px 24px 30px 24px; color: #ffffff;">
              <img src="${LOGO}" width="56" height="56" alt="HidroAlly" style="display: block; border: 0; border-radius: 28px; margin: 0 auto 12px auto;">
              <p style="margin: 0; font-size: 18px; font-weight: bold; color: #ffffff;">HidroAlly</p>
              <p style="margin: 4px 0 0 0; font-size: 13px; color: #D8B4FE;">Powered by Giftovate Therapeutics Ltd.</p>
              <table border="0" cellspacing="0" cellpadding="0" align="center" style="margin: 22px auto 20px auto;">
                <tr>${socials}</tr>
              </table>
              <p style="margin: 0; font-size: 13px; line-height: 1.8;">${links}</p>
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 22px 0 18px 0;"><tr><td style="border-top: 1px solid #5B3A99; font-size: 0; line-height: 0;">&nbsp;</td></tr></table>
              <p style="margin: 0; font-size: 12px; line-height: 1.7; color: #C4B5FD;">You are receiving this email because you created a HidroAlly account.<br><a href="${unsubscribeUrl}" target="_blank" style="color: #ffffff; text-decoration: underline;">Unsubscribe</a> anytime from HidroAlly updates and tips.</p>
              <p style="margin: 14px 0 0 0; font-size: 11px; line-height: 1.6; color: #A78BFA;">&copy; ${year} HidroAlly &middot; Powered by Giftovate Therapeutics Ltd. All rights reserved.</p>
            </td>
          </tr>`;
}

export function welcomeEmailHtml(unsubscribeUrl: string, year: number): string {
  const features = FEATURES.map(([name, text]) => `<li style="margin-bottom: 10px;"><strong>${name}:</strong> ${text}</li>`).join('\n                ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to HidroAlly</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 20px;">
    <tr>
      <td align="center">
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
          <tr>
            <td align="center" style="background: linear-gradient(135deg, #7c3aed, #6d28d9); padding: 30px 20px; color: #ffffff;">
              <h1 style="margin: 0; font-size: 26px; font-weight: bold; letter-spacing: 0.5px;">HidroAlly</h1>
              <p style="margin: 6px 0 0 0; font-size: 14px; opacity: 0.9;">Empowering Hyperhidrosis Warriors</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 40px 30px; color: #334155;">
              <h2 style="margin-top: 0; font-size: 22px; color: #1e293b; font-weight: 700;">Welcome to the Inner Circle!</h2>
              <p style="line-height: 1.6; font-size: 15px;">Hi there,</p>
              <p style="line-height: 1.6; font-size: 15px;">Your email is confirmed! You are now officially part of an exclusive community helping us refine the world’s first AIoT ecosystem designed to restore bodily dignity, comfort, and productivity to hyperhidrosis warriors.</p>

              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f3e8ff; border-left: 4px solid #7c3aed; border-radius: 4px; margin: 28px 0;">
                <tr>
                  <td style="padding: 20px; color: #581c87; font-size: 14px; line-height: 1.6;">
                    <strong>The Giftovate Vision:</strong> HidroAlly is more than an app, it is an end-to-end medical ecosystem combining software AI, hardware wearables, and physical Oasis micro-relief stations designed to permanently solve the hyperhidrosis care gap in Africa and beyond.
                  </td>
                </tr>
              </table>

              <h3 style="font-size: 18px; color: #1e293b; margin-top: 30px; margin-bottom: 16px; font-weight: 700;">What you can do right now in your dashboard:</h3>

              <ul style="padding-left: 20px; margin: 0; line-height: 1.8; font-size: 15px; color: #334155;">
                ${features}
              </ul>

              <table border="0" cellspacing="0" cellpadding="0" style="margin: 36px 0 28px 0;">
                <tr>
                  <td align="center" style="border-radius: 6px; background-color: #7c3aed;">
                    <a href="${SITE}" target="_blank" style="font-size: 16px; font-weight: bold; color: #ffffff; text-decoration: none; padding: 14px 28px; display: inline-block; border-radius: 6px;">Launch My HidroAlly Dashboard</a>
                  </td>
                </tr>
              </table>

              <p style="line-height: 1.6; font-size: 13px; color: #64748b; margin-bottom: 0;">Need assistance? Our clinical assistant and support team are available anytime inside your app or at <a href="mailto:support@hidroally.com" style="color: #7c3aed; text-decoration: none;">support@hidroally.com</a>.</p>
            </td>
          </tr>
          ${emailFooterHtml(unsubscribeUrl, year)}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
