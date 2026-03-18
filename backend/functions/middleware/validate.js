/**
 * middleware/validate.js
 * Input validation helpers for all Catalyst function endpoints.
 */

function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
function isPhone(v) { return !v || /^\+?[\d\s\-().]{7,20}$/.test(v); }
function isStrongPassword(v) {
  return v && v.length >= 8 && /[A-Z]/.test(v) && /[0-9]/.test(v);
}

function validateCreateUser(body) {
  const errors = [];
  if (!body.name?.trim())            errors.push('Name is required');
  if (!body.email?.trim())           errors.push('Email is required');
  else if (!isEmail(body.email))     errors.push('Invalid email format');
  if (!body.password)                errors.push('Password is required');
  else if (!isStrongPassword(body.password)) errors.push('Password must be ≥8 chars with uppercase & number');
  if (!body.roleId)                  errors.push('Role is required');
  if (body.phone && !isPhone(body.phone)) errors.push('Invalid phone format');
  return errors;
}

function validateUpdateUser(body) {
  const errors = [];
  if (!body.id) errors.push('User ID required');
  if (body.email && !isEmail(body.email)) errors.push('Invalid email format');
  if (body.password && !isStrongPassword(body.password)) errors.push('New password must be ≥8 chars');
  if (body.phone && !isPhone(body.phone)) errors.push('Invalid phone format');
  return errors;
}

function throwIfInvalid(errors) {
  if (errors.length) {
    const err = new Error(errors[0]);
    err.status = 422;
    err.errors = errors;
    throw err;
  }
}

module.exports = { validateCreateUser, validateUpdateUser, throwIfInvalid, isEmail, isStrongPassword };