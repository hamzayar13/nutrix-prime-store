'use strict';
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { ApiError } = require('./logic');

const COOKIE = 'np_admin';
const MAX_AGE_MS = 12 * 3600 * 1000;

function sameSecret(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function makeAuth(config) {
  const secret = config.jwtSecret || (config.isProd ? '' : 'dev-only-secret-change-me');

  function login(password) {
    if (!config.adminPassword || !secret) throw new ApiError(503, 'admin_disabled', 'Admin login is not configured on this server.');
    if (typeof password !== 'string' || !sameSecret(password, config.adminPassword)) {
      throw new ApiError(401, 'bad_password', 'Wrong password.');
    }
    return jwt.sign({ role: 'admin' }, secret, { expiresIn: '12h' });
  }

  function cookieOptions() {
    return { httpOnly: true, sameSite: 'strict', secure: config.isProd, maxAge: MAX_AGE_MS, path: '/' };
  }

  function requireAdmin(req, res, next) {
    try {
      const token = req.cookies && req.cookies[COOKIE];
      if (!token) throw new ApiError(401, 'unauthorized', 'Please log in.');
      let payload;
      try {
        payload = jwt.verify(token, secret);
      } catch (e) {
        throw new ApiError(401, 'unauthorized', 'Your session has ended. Please log in again.');
      }
      if (payload.role !== 'admin') throw new ApiError(401, 'unauthorized', 'Please log in.');
      // Changes need a custom header, which other websites cannot send.
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-np-csrf') !== '1') {
        throw new ApiError(403, 'csrf', 'Request blocked.');
      }
      next();
    } catch (e) {
      next(e);
    }
  }

  return { COOKIE, login, cookieOptions, requireAdmin };
}

module.exports = { makeAuth };
