const inviteModel = require('../models/invite.model');
const { logAuditStandalone } = require('../models/audit.model');
const invite = require('../utils/inviteCode');

async function create(req, res) {
  try {
    const count = await inviteModel.countRecentInvites(req.user.id);
    if (count >= 20) {
      return res.status(429).json({ error: 'Too many IDs created, try later' });
    }

    const { role, name, email } = req.body;
    const expiresInHours = Number(req.body.expiresInHours ?? 48);
    const code = invite.generate();

    const result = await inviteModel.createInviteTransaction({
      companyId: req.user.companyId,
      codeHash: invite.hash(code),
      role,
      name,
      email,
      createdBy: req.user.id,
      expiresInHours
    });

    if (!result.ok) return res.status(result.status).json({ error: result.error });

    res.set('Cache-Control', 'no-store');
    return res.status(201).json({ code, expiresInHours });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

async function list(req, res) {
  try {
    const rows = await inviteModel.listInvites(req.user.companyId);
    return res.json(rows);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

async function revoke(req, res) {
  try {
    const revoked = await inviteModel.revokeInvite({
      inviteId: req.body.inviteId,
      companyId: req.user.companyId
    });
    if (!revoked) return res.status(404).json({ error: 'Invite not found or already used' });

    logAuditStandalone({
      companyId: req.user.companyId,
      actorId: req.user.id,
      action: 'INVITE_REVOKED',
      entityType: 'invite',
      entityId: req.body.inviteId
    }).catch(console.error);

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

module.exports = { create, list, revoke };