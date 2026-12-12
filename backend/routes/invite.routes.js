const router = require('express').Router();
const auth = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { createInviteSchema, revokeInviteSchema } = require('../schemas/signup.schema');
const inviteController = require('../controllers/invite.controller');

router.post('/create', auth(['ADMIN']), validate(createInviteSchema), inviteController.create);
router.post('/list', auth(['ADMIN']), inviteController.list);
router.post('/revoke', auth(['ADMIN']), validate(revokeInviteSchema), inviteController.revoke);

module.exports = router;