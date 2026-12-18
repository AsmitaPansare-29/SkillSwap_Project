/**
 * middleware/roleMiddleware.js
 * Restricts a route to specific roles. Must run after authMiddleware.
 * Usage: router.get('/admin/stats', authMiddleware, roleMiddleware('admin'), handler)
 */
function roleMiddleware(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have permission to perform this action' });
    }
    next();
  };
}

module.exports = roleMiddleware;
