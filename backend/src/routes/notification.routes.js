const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notification.controller');

router.get('/passenger', notificationController.getPassengerNotifications);
router.get('/driver', notificationController.getDriverNotifications);
router.patch('/:id/read', notificationController.markAsRead);

module.exports = router;