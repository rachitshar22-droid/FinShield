async function sendMail({ to, subject, html }) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify({
      sender: { name: 'FinShield', email: process.env.BREVO_SENDER }, // .env wala exact naam check kar lena
      to: [{ email: to }],
      subject,
      htmlContent: html
    })
  });
  if (!r.ok) {
    const errText = await r.text();
    console.error('Brevo API error:', r.status, errText);
    throw new Error('mail failed');
  }
}

module.exports = { sendMail };