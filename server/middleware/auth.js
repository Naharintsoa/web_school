/**
 * Middleware d'authentification — vérifie le JWT depuis le cookie httpOnly
 */
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';

export async function requireAuth(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ message: 'Non authentifié.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Session invalide ou expirée.' });
  }

  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.username, u.full_name, u.role_id, u.is_active,
              u.is_super_admin, r.label AS role_label, r.permissions
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`,
      [payload.userId]
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Session invalide ou expirée.' });
    }
    req.user = {
      ...payload,
      userId: user.id,
      username: user.username,
      fullName: user.full_name,
      roleId: user.role_id,
      roleLabel: user.role_label,
      permissions: Array.isArray(user.permissions) ? user.permissions : JSON.parse(user.permissions),
      isSuperAdmin: user.is_super_admin,
    };
    return next();
  } catch (err) {
    console.error('Erreur vérification session:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
}

export function requireAnyPermission(...permissions) {
  return (req, res, next) => {
    if (req.user.isSuperAdmin || permissions.some(permission => req.user.permissions.includes(permission))) {
      return next();
    }
    return res.status(403).json({ message: 'Permission insuffisante.' });
  };
}

export function denyUnlinkedParent(req, res, next) {
  if (!req.user.isSuperAdmin && req.user.roleId === 'parent') {
    return res.status(403).json({ message: 'Accès parent indisponible tant que les enfants ne sont pas associés au compte.' });
  }
  return next();
}

export function canDelegatePermissions(user, permissions) {
  return Array.isArray(permissions) &&
    permissions.every(permission => typeof permission === 'string' &&
      (user.isSuperAdmin || user.permissions.includes(permission)));
}
