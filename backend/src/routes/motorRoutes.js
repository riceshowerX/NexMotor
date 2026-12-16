// routes/motorRoutes.js —— 电机接口路由
// 公开：列表 / 详情 / CSV 导出；写操作需登录且为 admin 角色。
const express = require('express');
const motorController = require('../controllers/motorController');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', motorController.getMotors);
router.get('/export', motorController.exportMotors); // 必须早于 /:id，否则会被当成 id
router.get('/stats', motorController.getMotorStats); // 同上，必须早于 /:id
router.post(
  '/import',
  authenticateToken,
  requireRole('admin'),
  express.text({ type: ['text/csv', 'text/plain'], limit: '2mb' }),
  motorController.importMotors
);
router.get('/:id', motorController.getMotorById);
router.get('/:id/related', motorController.getRelatedMotors);

router.post('/', authenticateToken, requireRole('admin'), motorController.addMotor);
router.put('/:id', authenticateToken, requireRole('admin'), motorController.updateMotor);
router.delete('/:id', authenticateToken, requireRole('admin'), motorController.deleteMotor);

module.exports = router;
