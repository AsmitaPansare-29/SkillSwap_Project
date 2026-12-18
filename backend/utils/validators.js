/**
 * utils/validators.js
 * Small, dependency-free validation helpers used across controllers.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

// At least 6 chars, one letter, one number - kept simple on purpose.
function isValidPassword(password) {
  if (typeof password !== 'string' || password.length < 6) return false;
  return /[A-Za-z]/.test(password) && /\d/.test(password);
}

function isNonEmptyString(value, maxLen = 1000) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

function isPositiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0;
}

function isValidStars(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5;
}

const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function isValidDay(day) {
  return VALID_DAYS.includes(day);
}

// HH:MM or HH:MM:SS 24-hour format
function isValidTime(time) {
  return typeof time === 'string' && /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/.test(time);
}

module.exports = {
  isValidEmail,
  isValidPassword,
  isNonEmptyString,
  isPositiveInt,
  isValidStars,
  isValidDay,
  isValidTime,
  VALID_DAYS,
};
