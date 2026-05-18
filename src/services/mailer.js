const nodemailer = require('nodemailer');
require('dotenv').config();

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  requireTLS: true,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
});

function buildHtml(name, code) {
  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:'Segoe UI',Helvetica,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:30px 0">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)">
        <tr>
          <td style="background:linear-gradient(135deg,#e74c3c,#c0392b);padding:32px 24px;text-align:center">
            <div style="font-size:42px;line-height:1;margin-bottom:8px">🏠</div>
            <h1 style="color:#fff;font-size:24px;margin:0;letter-spacing:1px">MANOA TRANO</h1>
            <p style="color:rgba(255,255,255,.8);font-size:13px;margin:4px 0 0">Immobilier Madagascar</p>
          </td>
        </tr>
        <tr><td style="padding:32px 28px">
          <p style="font-size:15px;color:#333;margin:0 0 16px">Bonjour <strong style="color:#e74c3c">${name}</strong>,</p>
          <p style="font-size:14px;color:#555;margin:0 0 20px">Merci d'utiliser MANOA TRANO. Voici votre code de vérification :</p>
          <div style="background:#fef2f2;border:2px dashed #e74c3c;border-radius:12px;padding:20px;text-align:center;margin:0 0 20px">
            <div style="font-size:13px;color:#e74c3c;font-weight:600;margin-bottom:6px">CODE DE VÉRIFICATION</div>
            <div style="font-size:42px;font-weight:800;letter-spacing:10px;color:#c0392b;font-family:monospace">${code}</div>
          </div>
          <p style="font-size:13px;color:#888;margin:0 0 8px">Ce code expire dans <strong style="color:#e74c3c">10 minutes</strong>.</p>
          <p style="font-size:13px;color:#888;margin:0">Si vous n'avez pas demandé ce code, ignorez cet email.</p>
        </td></tr>
        <tr><td style="background:#fafafa;padding:20px 28px;text-align:center;border-top:1px solid #eee">
          <p style="font-size:12px;color:#aaa;margin:0">MANOA TRANO — Votre partenaire immobilier à Madagascar</p>
          <p style="font-size:11px;color:#bbb;margin:6px 0 0">© ${new Date().getFullYear()} MANOA TRANO. Tous droits réservés.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const sendOtpEmail = async (to, name, code) => {
  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject: 'MANOA TRANO — Votre code de vérification',
    html: buildHtml(name, code),
  });
};

module.exports = { sendOtpEmail };
