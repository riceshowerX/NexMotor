// routes/authRoutes.js —— 认证路由
const express = require('express');
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { passwordLimiter, loginLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/login', loginLimiter, authController.login);
router.get('/me', authenticateToken, authController.getCurrentUser);
// 改密接口先鉴权再限流，避免匿名请求消耗配额
router.post('/change-password', authenticateToken, passwordLimiter, authController.changePassword);
router.post('/logout', authController.logout);

module.exports = router;
