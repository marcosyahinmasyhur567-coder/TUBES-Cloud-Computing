/**
 * CloudCampus Storage — Auth Middleware
 */

const requireAuth = (req, res, next) => {
  if (req.session && req.session.userId) {
    return next();
  }
  return res.status(401).json({
    success: false,
    message: 'Unauthorized. Silahkan login terlebih dahulu.'
  });
};

module.exports = { requireAuth };
