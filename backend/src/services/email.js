export async function sendPasswordResetEmail({to,resetUrl}) {
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM) throw new Error('Password reset email is not configured.');
  const html='<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#292820"><h1>Reset your ECard password</h1><p>We received a request to reset your password. This link expires in 30 minutes and can only be used once.</p><p><a href="'+resetUrl+'" style="display:inline-block;padding:12px 18px;background:#df6948;color:white;text-decoration:none">Choose a new password</a></p><p>If you did not request this, you can ignore this email.</p></div>';
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),body:JSON.stringify({from:process.env.EMAIL_FROM,to:[to],subject:'Reset your ECard password',html})});
  if(!response.ok){const detail=await response.text();console.error('Reset email provider rejected request:',response.status,detail.slice(0,500));throw new Error('Password reset email could not be delivered.');}
  return response.json();
}

const escapeHtml = value => String(value ?? '').replace(/[&<>\"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

export async function sendInquiryNotificationEmail({to, ownerName, cardName, visitorName, visitorEmail, visitorPhone, message}) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) throw new Error('Inquiry notification email is not configured.');
  const safeOwner = escapeHtml(ownerName || 'there');
  const safeCard = escapeHtml(cardName || 'your ECard');
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#292820"><h1>New inquiry for ${safeCard}</h1><p>Hello ${safeOwner},</p><p>You received a new message through your published ECard.</p><p><b>From:</b> ${escapeHtml(visitorName)}<br><b>Email:</b> ${escapeHtml(visitorEmail)}<br><b>Phone:</b> ${escapeHtml(visitorPhone)}</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p><p>Sign in to ECard to view and manage your inquiries.</p></div>`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: 'New inquiry on your ECard', html }),
  });
  if (!response.ok) {
    await response.text();
    throw new Error('Inquiry notification email could not be delivered.');
  }
  return response.json();
}
